import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';

const DEFAULT_BUCKET = 'pikmin-postcard-data';
const DEFAULT_PREFIX = 'postcard-data';
const DEFAULT_CONCURRENCY = 8;
const SHARD_COUNT = 4_096;

function argumentValue(name) {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

function argumentValues(name) {
  const prefix = `--${name}=`;
  return process.argv.filter((value) => value.startsWith(prefix)).map((value) => value.slice(prefix.length));
}

function ensureChildPath(parent, child) {
  const childRelative = relative(parent, child);
  if (!childRelative || childRelative.startsWith(`..${sep}`) || childRelative === '..') {
    throw new Error(`Unsafe upload path: ${child}`);
  }
}

function run(command, args) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, {
      cwd: resolve('.'),
      env: {
        ...process.env,
        WRANGLER_HIDE_BANNER: 'true',
        WRANGLER_SEND_METRICS: 'false',
        WRANGLER_WRITE_LOGS: 'false',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let settled = false;
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      rejectRun(new Error(`Wrangler timed out: ${output.slice(-4_000)}`));
    }, 120_000);
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      rejectRun(error);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (code === 0) resolveRun(output);
      else rejectRun(new Error(`Wrangler exited with ${code}: ${output.slice(-4_000)}`));
    });
  });
}

function wait(milliseconds) {
  return new Promise((resolveWait) => setTimeout(resolveWait, milliseconds));
}

async function retry(operation, label) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await operation();
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        const retryAfter = Number(error?.retryAfterMs);
        await wait(Number.isFinite(retryAfter) ? retryAfter : attempt * 1_500);
      }
    }
  }
  throw new Error(`Failed to upload ${label}`, { cause: lastError });
}

const dataDirectory = resolve(argumentValue('data-dir') ?? 'dist/postcard-data');
const bucket = argumentValue('bucket') ?? DEFAULT_BUCKET;
const prefix = (argumentValue('prefix') ?? DEFAULT_PREFIX).replace(/^\/+|\/+$/g, '');
const concurrency = Number(argumentValue('concurrency') ?? DEFAULT_CONCURRENCY);
const transport = argumentValue('transport') ?? (
  process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID
    ? 'api'
    : 'wrangler'
);
if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 32) {
  throw new Error('Upload concurrency must be an integer from 1 to 32');
}
if (!['wrangler', 'api'].includes(transport)) throw new Error('Upload transport must be wrangler or api');
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
if (
  transport === 'api'
  && (!apiToken || !accountId || !/^[a-f0-9]{32}$/i.test(accountId))
) throw new Error('API transport requires CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID');

async function uploadViaApi(file, key, metadata) {
  const body = await readFile(file);
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/r2/buckets/${encodeURIComponent(bucket)}/objects/${encodedKey}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': metadata.contentType,
        ...(metadata.contentEncoding ? { 'Content-Encoding': metadata.contentEncoding } : {}),
        'Cache-Control': metadata.cacheControl,
      },
      body,
      signal: AbortSignal.timeout(120_000),
    },
  );
  if (!response.ok) {
    const detail = (await response.text()).slice(-2_000);
    const error = new Error(`Cloudflare API ${response.status}: ${detail}`);
    const retryAfterSeconds = Number(response.headers.get('retry-after'));
    if (Number.isFinite(retryAfterSeconds)) error.retryAfterMs = retryAfterSeconds * 1_000;
    throw error;
  }
  await response.arrayBuffer();
}

async function uploadObject(file, key, metadata) {
  if (transport === 'api') return uploadViaApi(file, key, metadata);
  return run(process.execPath, [
    wranglerPath,
    'r2',
    'object',
    'put',
    `${bucket}/${key}`,
    '--file',
    file,
    '--content-type',
    metadata.contentType,
    ...(metadata.contentEncoding ? ['--content-encoding', metadata.contentEncoding] : []),
    '--cache-control',
    metadata.cacheControl,
    '--remote',
    '--force',
  ]);
}

const manifestPath = join(dataDirectory, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const bundleCountryCodes = argumentValues('countries')
  .flatMap((value) => value.split(','))
  .map((value) => value.trim().toUpperCase())
  .filter(Boolean);
const lookup = manifest.lookup;
if (
  lookup?.format !== 'guid-shard-json-v1'
  || lookup?.hash !== 'sha256-prefix-12'
  || lookup?.shardCount !== SHARD_COUNT
  || !/^[a-f0-9]{16,64}$/.test(lookup?.version ?? '')
  || lookup?.sourceTotalCount !== manifest.totalCount
  || !Number.isSafeInteger(lookup?.totalCount)
  || lookup?.totalCount <= 0
  || lookup?.totalCount > lookup?.sourceTotalCount
  || !Number.isSafeInteger(lookup?.maxCompressedBytes)
  || lookup?.maxCompressedBytes <= 0
  || lookup?.maxCompressedBytes > 1024 * 1024
  || !Number.isSafeInteger(lookup?.maxDecodedBytes)
  || lookup?.maxDecodedBytes <= 0
  || lookup?.maxDecodedBytes > 1024 * 1024
  || typeof lookup?.urlTemplate !== 'string'
  || !lookup.urlTemplate.includes('{shard}')
) throw new Error('Manifest does not contain a valid postcard lookup index');

const relativeTemplate = lookup.urlTemplate.replace(/^\.\//, '');
const localTemplate = resolve(dataDirectory, relativeTemplate);
ensureChildPath(dataDirectory, localTemplate);
const lookupDirectory = dirname(localTemplate);
const wranglerPath = resolve('node_modules/wrangler/bin/wrangler.js');
await stat(wranglerPath);
const report = JSON.parse(await readFile(join(lookupDirectory, 'report.json'), 'utf8'));
if (
  report?.version !== lookup.version
  || report?.verifiedCount !== lookup.totalCount
  || !Array.isArray(report?.shards)
  || report.shards.length !== SHARD_COUNT
) throw new Error('Lookup verification report does not match the manifest');
const reportShards = new Map(report.shards.map((entry) => [entry.shard, entry]));

const bundleUploads = [];
for (const countryCode of bundleCountryCodes) {
  const country = manifest.countries[countryCode];
  if (!country) throw new Error(`Manifest does not contain ${countryCode}`);
  const entries = country.parts
    ? Object.entries(country.parts).map(([partCode, entry]) => ({ partCode, entry }))
    : [{ partCode: '', entry: country }];
  for (const { partCode, entry } of entries) {
    if (!entry.url || entry.count <= 0) continue;
    const relativeUrl = entry.url.replace(/^\.\//, '');
    const file = resolve(dataDirectory, relativeUrl);
    ensureChildPath(dataDirectory, file);
    const fileStats = await stat(file);
    const checksumMatch = String(entry.checksum ?? '').match(/^sha256:([a-f0-9]{64})$/);
    if (!checksumMatch || fileStats.size !== entry.sizeBytes) {
      throw new Error(`Invalid ${countryCode}${partCode ? `:${partCode}` : ''} bundle metadata`);
    }
    const bytes = await readFile(file);
    if (createHash('sha256').update(bytes).digest('hex') !== checksumMatch[1]) {
      throw new Error(`Checksum mismatch: ${file}`);
    }
    bundleUploads.push({
      label: `${countryCode}${partCode ? `:${partCode}` : ''}`,
      file,
      key: `${prefix}/${relativeUrl.replace(/\\/g, '/')}`,
    });
  }
}

const shards = [];
for (let index = 0; index < SHARD_COUNT; index += 1) {
  const name = index.toString(16).padStart(3, '0');
  const file = join(lookupDirectory, `${name}.bin`);
  const fileStats = await stat(file);
  const expected = reportShards.get(name);
  if (
    !expected
    || !fileStats.isFile()
    || fileStats.size !== expected.compressedBytes
    || fileStats.size <= 0
    || fileStats.size > lookup.maxCompressedBytes
    || !Number.isSafeInteger(expected.decodedBytes)
    || expected.decodedBytes <= 0
    || expected.decodedBytes > lookup.maxDecodedBytes
    || !Number.isSafeInteger(expected.count)
    || expected.count <= 0
    || !/^[a-f0-9]{64}$/.test(expected.checksum ?? '')
  ) {
    throw new Error(`Invalid local lookup shard: ${file}`);
  }
  const fileBytes = await readFile(file);
  const checksum = createHash('sha256').update(fileBytes).digest('hex');
  if (checksum !== expected.checksum) throw new Error(`Checksum mismatch: ${file}`);
  shards.push({
    name,
    file,
    key: `${prefix}/${relativeTemplate.replace('{shard}', name).replace(/\\/g, '/')}`,
  });
}
if (shards.reduce((sum, shard) => sum + reportShards.get(shard.name).count, 0) !== lookup.totalCount) {
  throw new Error('Lookup report shard counts do not match the manifest');
}

const startedAt = Date.now();
if (bundleUploads.length > 0) {
  process.stdout.write(`Uploading ${bundleUploads.length} postcard data bundles before the lookup index\n`);
  let uploadedBundles = 0;
  while (uploadedBundles < bundleUploads.length) {
    const batchEnd = Math.min(uploadedBundles + Math.min(concurrency, 4), bundleUploads.length);
    await Promise.all(bundleUploads.slice(uploadedBundles, batchEnd).map((bundle) => retry(
      () => uploadObject(bundle.file, bundle.key, {
        contentType: 'application/x-ndjson; charset=utf-8',
        contentEncoding: 'gzip',
        cacheControl: 'public, max-age=300, must-revalidate',
      }),
      bundle.label,
    )));
    uploadedBundles = batchEnd;
    process.stdout.write(`Uploaded ${uploadedBundles}/${bundleUploads.length} data bundles\n`);
  }
}
const uploadShard = async (shard) => {
  await retry(
    () => uploadObject(shard.file, shard.key, {
      contentType: 'application/json; charset=utf-8',
      contentEncoding: 'gzip',
      cacheControl: 'public, max-age=31536000, immutable',
    }),
    shard.name,
  );
};

const statePath = join(lookupDirectory, 'upload-state.json');
let nextIndex = 0;
try {
  const state = JSON.parse(await readFile(statePath, 'utf8'));
  if (
    state?.version === lookup.version
    && state?.bucket === bucket
    && state?.prefix === prefix
    && Number.isSafeInteger(state?.nextIndex)
    && state.nextIndex >= 0
    && state.nextIndex <= shards.length
  ) nextIndex = state.nextIndex;
} catch (error) {
  if (error?.code !== 'ENOENT') throw error;
}

process.stdout.write(
  `Uploading ${shards.length.toLocaleString()} immutable lookup shards via ${transport} `
    + `with concurrency ${concurrency}`
    + (nextIndex > 0 ? ` (resuming after ${nextIndex.toLocaleString()})` : '')
    + '\n',
);
const resumedAt = nextIndex;
let lastLoggedIndex = nextIndex;
while (nextIndex < shards.length) {
  const batchEnd = Math.min(nextIndex + concurrency, shards.length);
  await Promise.all(shards.slice(nextIndex, batchEnd).map(uploadShard));
  nextIndex = batchEnd;
  await writeFile(statePath, `${JSON.stringify({
    version: lookup.version,
    bucket,
    prefix,
    nextIndex,
  })}\n`);
  if (nextIndex - lastLoggedIndex >= 100 || nextIndex === shards.length) {
    const elapsedSeconds = Math.max((Date.now() - startedAt) / 1_000, 1);
    const uploadedThisRun = nextIndex - resumedAt;
    const rate = uploadedThisRun / elapsedSeconds;
    const remainingMinutes = (shards.length - nextIndex) / Math.max(rate, 0.01) / 60;
    process.stdout.write(
      `Uploaded ${nextIndex.toLocaleString()}/${shards.length.toLocaleString()} shards `
        + `(${remainingMinutes.toFixed(1)} min remaining)\n`,
    );
    lastLoggedIndex = nextIndex;
  }
}

// The mutable pointer is uploaded only after every immutable shard succeeds.
await retry(
  () => uploadObject(manifestPath, `${prefix}/manifest.json`, {
    contentType: 'application/json; charset=utf-8',
    cacheControl: 'public, max-age=300, must-revalidate',
  }),
  'manifest.json',
);
await rm(statePath, { force: true });
process.stdout.write(`Uploaded manifest last; lookup ${lookup.version} is now active\n`);
