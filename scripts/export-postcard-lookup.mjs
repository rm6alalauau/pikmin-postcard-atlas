import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import {
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { once } from 'node:events';
import { basename, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { createGunzip, gunzipSync, gzipSync } from 'node:zlib';

const FORMAT = 'guid-shard-json-v1';
const HASH = 'sha256-prefix-12';
const SHARD_COUNT = 4_096;
const STAGING_GROUP_COUNT = 64;
const SHARDS_PER_GROUP = SHARD_COUNT / STAGING_GROUP_COUNT;
const OUTPUT_ROOT_NAME = 'guid-index';
const FORMAT_VERSION = 'v1';
const MAX_REPAIRED_LINE_BYTES = 1024 * 1024;

function argumentValue(name) {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

function ensureChildPath(parent, child) {
  const childRelative = relative(parent, child);
  if (!childRelative || childRelative.startsWith(`..${sep}`) || childRelative === '..') {
    throw new Error(`Unsafe generated path: ${child}`);
  }
}

function shardNumber(guid) {
  const digest = createHash('sha256').update(guid, 'utf8').digest();
  return (digest[0] << 4) | (digest[1] >>> 4);
}

function shardName(shard) {
  return shard.toString(16).padStart(3, '0');
}

function percentile(values, fraction) {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor((sorted.length - 1) * fraction)] ?? 0;
}

function sourceFingerprint(manifest) {
  const countries = Object.entries(manifest.countries)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([countryCode, entry]) => [countryCode, ...bundleEntries(entry).map((bundle) => [
      bundle.code,
      bundle.entry.url,
      bundle.entry.count,
      bundle.entry.sizeBytes,
      bundle.entry.checksum ?? '',
    ])]);
  return createHash('sha256')
    .update(JSON.stringify({ format: FORMAT, hash: HASH, countries }))
    .digest('hex')
    .slice(0, 24);
}

function bundleEntries(entry) {
  if (!entry.parts) return [{ code: '', entry }];
  return Object.entries(entry.parts)
    .filter(([, part]) => part.url && part.count > 0)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([code, part]) => ({ code, entry: part }));
}

function artifactVersion(shardMetrics) {
  const artifact = shardMetrics.map((metric) => [
    metric.shard,
    metric.count,
    metric.compressedBytes,
    metric.decodedBytes,
    metric.checksum,
  ]);
  return createHash('sha256').update(JSON.stringify(artifact)).digest('hex').slice(0, 32);
}

async function sha256File(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

function compactRecord(value, countryCode, source) {
  const guid = value?.g ?? value?.guid;
  const name = value?.n ?? value?.name;
  const latitude = value?.la ?? value?.lat ?? value?.latitude;
  const longitude = value?.ln ?? value?.lng ?? value?.longitude;
  const imageUrl = value?.i ?? value?.image_url ?? '';
  const tags = value?.t ?? value?.tags ?? [];
  const subRegion = value?.s ?? value?.sub_region ?? '';
  const recordCountry = String(value?.country_code ?? countryCode).toUpperCase();

  if (
    typeof guid !== 'string'
    || guid.length === 0
    || guid.length > 512
    || typeof name !== 'string'
    || name.length === 0
    || name.length > 512
    || typeof latitude !== 'number'
    || !Number.isFinite(latitude)
    || latitude < -90
    || latitude > 90
    || typeof longitude !== 'number'
    || !Number.isFinite(longitude)
    || longitude < -180
    || longitude > 180
    || typeof imageUrl !== 'string'
    || imageUrl.length > 4_096
    || !Array.isArray(tags)
    || tags.length > 50
    || tags.some((tag) => typeof tag !== 'string' || tag.length > 100)
    || !/^[A-Z]{2}$/.test(recordCountry)
    || recordCountry !== countryCode
    || typeof subRegion !== 'string'
    || subRegion.length > 256
  ) {
    throw new Error(`Invalid postcard record in ${source}: ${String(guid)}`);
  }

  if (imageUrl !== '') {
    let parsedImageUrl;
    try {
      parsedImageUrl = new URL(imageUrl);
    } catch {
      throw new Error(`Invalid postcard image URL in ${source}: ${guid}`);
    }
    if (!['http:', 'https:'].includes(parsedImageUrl.protocol)) {
      throw new Error(`Unsafe postcard image URL in ${source}: ${guid}`);
    }
  }

  return [
    guid,
    [name, latitude, longitude, imageUrl, tags, recordCountry, subRegion],
  ];
}

async function* readPossiblyWrappedNdjson(path, onRepair) {
  const input = createReadStream(path).pipe(createGunzip());
  const lines = createInterface({ input, crlfDelay: Infinity });
  let pendingLines = [];
  let pendingStartLine = 0;
  let lineNumber = 0;

  for await (const line of lines) {
    lineNumber += 1;
    if (pendingLines.length === 0 && !line.trim()) continue;
    pendingLines.push(line);
    const candidates = pendingLines.length === 1
      ? pendingLines
      : [pendingLines.join('\\n'), pendingLines.join(' ')];
    let parsed;
    let parseError;
    for (const candidate of candidates) {
      try {
        parsed = JSON.parse(candidate);
        break;
      } catch (error) {
        parseError = error;
      }
    }
    if (parsed !== undefined) {
      if (pendingLines.length > 1) onRepair({ line: pendingStartLine, value: parsed });
      pendingLines = [];
      pendingStartLine = 0;
      yield parsed;
      continue;
    }
    if (!pendingStartLine) pendingStartLine = lineNumber;
    if (Buffer.byteLength(pendingLines.join('\n')) > MAX_REPAIRED_LINE_BYTES) {
      throw new Error(`Invalid NDJSON near ${path}:${pendingStartLine}`, { cause: parseError });
    }
  }

  if (pendingLines.length > 0) throw new Error(`Truncated NDJSON near ${path}:${pendingStartLine}`);
}

function localBundlePath(dataDirectory, bundleUrl) {
  if (typeof bundleUrl !== 'string' || !bundleUrl.startsWith('./')) {
    throw new Error(`Lookup export requires a local relative bundle URL: ${bundleUrl}`);
  }
  const path = resolve(dataDirectory, bundleUrl.slice(2));
  ensureChildPath(dataDirectory, path);
  return path;
}

async function closeWriters(writers) {
  await Promise.all(writers.map((writer) => new Promise((resolveWriter, rejectWriter) => {
    writer.once('error', rejectWriter);
    writer.end(resolveWriter);
  })));
}

async function stageRecords(manifest, dataDirectory, stagingDirectory) {
  let writerError;
  const writers = Array.from({ length: STAGING_GROUP_COUNT }, (_, group) => {
    const writer = createWriteStream(
      join(stagingDirectory, `${group.toString(16).padStart(2, '0')}.ndjson`),
    );
    // A persistent listener keeps asynchronous cleanup errors from masking the
    // validation error that caused the cleanup.
    writer.on('error', (error) => {
      writerError ??= error;
    });
    return writer;
  });
  let totalCount = 0;
  let missingImageCount = 0;
  let httpImageCount = 0;
  const repairedRecords = [];

  try {
    const countryEntries = Object.entries(manifest.countries)
      .sort(([left], [right]) => left.localeCompare(right));
    for (const [countryCodeValue, entry] of countryEntries) {
      const countryCode = countryCodeValue.toUpperCase();
      let countryCount = 0;
      process.stdout.write(`Hashing ${countryCode} (${entry.count.toLocaleString()} records)\n`);

      for (const bundle of bundleEntries(entry)) {
        const bundlePath = localBundlePath(dataDirectory, bundle.entry.url);
        const bundleStats = await stat(bundlePath);
        if (bundleStats.size !== bundle.entry.sizeBytes) {
          throw new Error(
            `${countryCode}${bundle.code ? `:${bundle.code}` : ''} bundle size mismatch: `
              + `manifest=${bundle.entry.sizeBytes}, file=${bundleStats.size}`,
          );
        }
        const checksumMatch = String(bundle.entry.checksum ?? '').match(/^sha256:([a-f0-9]{64})$/);
        if (!checksumMatch) throw new Error(`${countryCode}:${bundle.code} is missing a valid SHA-256 checksum`);
        const actualChecksum = await sha256File(bundlePath);
        if (actualChecksum !== checksumMatch[1]) {
          throw new Error(`${countryCode}:${bundle.code} bundle checksum mismatch`);
        }

        for await (const value of readPossiblyWrappedNdjson(bundlePath, (repair) => {
          repairedRecords.push({
            countryCode,
            file: basename(bundlePath),
            line: repair.line,
            guid: repair.value?.g ?? repair.value?.guid ?? '',
          });
        })) {
          if (writerError) throw writerError;
          const record = compactRecord(value, countryCode, bundlePath);
          if (record[1][3] === '') missingImageCount += 1;
          if (record[1][3].startsWith('http://')) httpImageCount += 1;
          const shard = shardNumber(record[0]);
          const group = shard >>> 6;
          if (!writers[group].write(`${JSON.stringify(record)}\n`)) {
            await once(writers[group], 'drain');
          }
          countryCount += 1;
          totalCount += 1;
        }
      }

      if (countryCount !== entry.count) {
        throw new Error(
          `${countryCode} count mismatch: manifest=${entry.count}, parsed=${countryCount}`,
        );
      }
    }
    if (writerError) throw writerError;
    await closeWriters(writers);
    if (writerError) throw writerError;
  } catch (error) {
    await Promise.all(writers.map((writer) => new Promise((resolveWriter) => {
      if (writer.closed) {
        resolveWriter();
        return;
      }
      writer.once('close', resolveWriter);
      writer.destroy();
    })));
    throw error;
  }

  if (totalCount !== manifest.totalCount) {
    throw new Error(`Total count mismatch: manifest=${manifest.totalCount}, parsed=${totalCount}`);
  }
  return { totalCount, missingImageCount, httpImageCount, repairedRecords };
}

function validateTuple(tuple, guid, source) {
  if (!Array.isArray(tuple) || tuple.length !== 7) {
    throw new Error(`Invalid lookup tuple in ${source}: ${guid}`);
  }
  compactRecord({
    g: guid,
    n: tuple[0],
    la: tuple[1],
    ln: tuple[2],
    i: tuple[3],
    t: tuple[4],
    country_code: tuple[5],
    s: tuple[6],
  }, tuple[5], source);
}

async function buildShards(stagingDirectory, outputDirectory, expectedTotalCount) {
  const shardMetrics = [];
  const duplicateGuidRecords = [];
  let totalCount = 0;
  let totalCompressedBytes = 0;
  let totalDecodedBytes = 0;

  for (let group = 0; group < STAGING_GROUP_COUNT; group += 1) {
    const groupPath = join(stagingDirectory, `${group.toString(16).padStart(2, '0')}.ndjson`);
    const shards = Array.from({ length: SHARDS_PER_GROUP }, () => Object.create(null));
    const lines = createInterface({ input: createReadStream(groupPath), crlfDelay: Infinity });

    for await (const line of lines) {
      if (!line) continue;
      const value = JSON.parse(line);
      if (!Array.isArray(value) || value.length !== 2 || typeof value[0] !== 'string') {
        throw new Error(`Invalid staged record in ${groupPath}`);
      }
      const [guid, tuple] = value;
      const shard = shardNumber(guid);
      if ((shard >>> 6) !== group) throw new Error(`Staged hash mismatch for ${guid}`);
      const localShard = shard & 63;
      validateTuple(tuple, guid, groupPath);
      if (Object.prototype.hasOwnProperty.call(shards[localShard], guid)) {
        const existing = shards[localShard][guid];
        const sameCoreRecord = existing
          .slice(0, 4)
          .every((field, index) => field === tuple[index]);
        if (!sameCoreRecord) throw new Error(`Conflicting postcard GUID: ${guid}`);
        existing[4] = [...new Set([...existing[4], ...tuple[4]])];
        duplicateGuidRecords.push({
          guid,
          keptCountryCode: existing[5],
          ignoredCountryCode: tuple[5],
        });
        continue;
      }
      shards[localShard][guid] = tuple;
    }

    for (let localShard = 0; localShard < SHARDS_PER_GROUP; localShard += 1) {
      const shard = (group << 6) | localShard;
      const name = shardName(shard);
      const records = shards[localShard];
      const count = Object.keys(records).length;
      const decoded = Buffer.from(JSON.stringify(records));
      const compressed = gzipSync(decoded, { level: 9 });
      const path = join(outputDirectory, `${name}.bin`);
      await writeFile(path, compressed);
      shardMetrics.push({
        shard: name,
        count,
        compressedBytes: compressed.byteLength,
        decodedBytes: decoded.byteLength,
        checksum: createHash('sha256').update(compressed).digest('hex'),
      });
      totalCount += count;
      totalCompressedBytes += compressed.byteLength;
      totalDecodedBytes += decoded.byteLength;
    }
    await rm(groupPath, { force: true });
    process.stdout.write(`Built shard group ${(group + 1).toString().padStart(2)}/${STAGING_GROUP_COUNT}\r`);
  }
  process.stdout.write('\n');

  if (totalCount + duplicateGuidRecords.length !== expectedTotalCount) {
    throw new Error(
      `Lookup count mismatch: source=${expectedTotalCount}, unique=${totalCount}, `
        + `duplicates=${duplicateGuidRecords.length}`,
    );
  }
  return {
    shardMetrics,
    duplicateGuidRecords,
    totalCount,
    totalCompressedBytes,
    totalDecodedBytes,
  };
}

async function verifyShards(outputDirectory, metrics, expectedTotalCount) {
  let verifiedCount = 0;
  for (const metric of metrics) {
    const path = join(outputDirectory, `${metric.shard}.bin`);
    const file = await readFile(path);
    const decoded = gunzipSync(file);
    if (file.byteLength !== metric.compressedBytes || decoded.byteLength !== metric.decodedBytes) {
      throw new Error(`Lookup size mismatch for shard ${metric.shard}`);
    }
    const records = JSON.parse(decoded.toString('utf8'));
    const entries = Object.entries(records);
    if (entries.length !== metric.count) throw new Error(`Lookup count mismatch for ${metric.shard}`);
    for (const [guid, tuple] of entries) {
      if (shardName(shardNumber(guid)) !== metric.shard) {
        throw new Error(`Lookup hash mismatch for ${guid}`);
      }
      validateTuple(tuple, guid, path);
    }
    verifiedCount += entries.length;
  }
  if (verifiedCount !== expectedTotalCount) {
    throw new Error(`Verified count mismatch: expected=${expectedTotalCount}, actual=${verifiedCount}`);
  }
  return verifiedCount;
}

const dataDirectory = resolve(argumentValue('data-dir') ?? 'dist/postcard-data');
const manifestPath = join(dataDirectory, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
if (
  !manifest
  || !manifest.countries
  || typeof manifest.totalCount !== 'number'
  || manifest.totalCount <= 0
) throw new Error('Invalid postcard data manifest');

const sourceVersion = sourceFingerprint(manifest);
const lookupRoot = join(dataDirectory, OUTPUT_ROOT_NAME, FORMAT_VERSION);
const buildingDirectory = join(lookupRoot, `.building-${sourceVersion}-${process.pid}`);
const stagingDirectory = join(dataDirectory, `.guid-index-staging-${sourceVersion}`);
ensureChildPath(dataDirectory, lookupRoot);
ensureChildPath(lookupRoot, buildingDirectory);
ensureChildPath(dataDirectory, stagingDirectory);

await rm(stagingDirectory, { recursive: true, force: true });
await rm(buildingDirectory, { recursive: true, force: true });
await mkdir(stagingDirectory, { recursive: true });
await mkdir(buildingDirectory, { recursive: true });

const startedAt = Date.now();
try {
  const staged = await stageRecords(manifest, dataDirectory, stagingDirectory);
  const built = await buildShards(stagingDirectory, buildingDirectory, staged.totalCount);
  const verifiedCount = await verifyShards(
    buildingDirectory,
    built.shardMetrics,
    built.totalCount,
  );
  const compressedSizes = built.shardMetrics.map((metric) => metric.compressedBytes);
  const decodedSizes = built.shardMetrics.map((metric) => metric.decodedBytes);
  const counts = built.shardMetrics.map((metric) => metric.count);
  const maxCompressedBytes = Math.max(...compressedSizes);
  const maxDecodedBytes = Math.max(...decodedSizes);
  const version = artifactVersion(built.shardMetrics);
  const outputDirectory = join(lookupRoot, version);
  ensureChildPath(lookupRoot, outputDirectory);

  manifest.lookup = {
    format: FORMAT,
    version,
    hash: HASH,
    shardCount: SHARD_COUNT,
    totalCount: built.totalCount,
    sourceTotalCount: staged.totalCount,
    urlTemplate: `./${OUTPUT_ROOT_NAME}/${FORMAT_VERSION}/${version}/{shard}.bin`,
    maxCompressedBytes: maxCompressedBytes + 1_024,
    maxDecodedBytes: maxDecodedBytes + 1_024,
  };

  const report = {
    generatedAt: new Date().toISOString(),
    elapsedSeconds: Math.round((Date.now() - startedAt) / 100) / 10,
    ...manifest.lookup,
    verifiedCount,
    totalCompressedBytes: built.totalCompressedBytes,
    totalDecodedBytes: built.totalDecodedBytes,
    counts: {
      p50: percentile(counts, 0.5),
      p95: percentile(counts, 0.95),
      max: Math.max(...counts),
    },
    compressedBytes: {
      p50: percentile(compressedSizes, 0.5),
      p95: percentile(compressedSizes, 0.95),
      max: maxCompressedBytes,
    },
    decodedBytes: {
      p50: percentile(decodedSizes, 0.5),
      p95: percentile(decodedSizes, 0.95),
      max: maxDecodedBytes,
    },
    shards: built.shardMetrics,
    repairedRecords: staged.repairedRecords,
    duplicateGuidRecords: built.duplicateGuidRecords,
    missingImageCount: staged.missingImageCount,
    httpImageCount: staged.httpImageCount,
  };
  await writeFile(join(buildingDirectory, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  await rm(outputDirectory, { recursive: true, force: true });
  await rename(buildingDirectory, outputDirectory);

  const temporaryManifestPath = `${manifestPath}.lookup.tmp`;
  await writeFile(temporaryManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await rename(temporaryManifestPath, manifestPath);

  process.stdout.write(
    `Lookup ${version}: ${verifiedCount.toLocaleString()} unique records, `
      + `${(built.totalCompressedBytes / 1024 / 1024).toFixed(1)} MiB compressed\n`,
  );
  process.stdout.write(
    `Shard gzip p50/p95/max: ${percentile(compressedSizes, 0.5).toLocaleString()} / `
      + `${percentile(compressedSizes, 0.95).toLocaleString()} / ${maxCompressedBytes.toLocaleString()} bytes\n`,
  );
  if (staged.repairedRecords.length > 0) {
    process.stdout.write(`Repaired ${staged.repairedRecords.length} wrapped NDJSON record(s); see report.json\n`);
  }
  if (built.duplicateGuidRecords.length > 0) {
    process.stdout.write(
      `Merged ${built.duplicateGuidRecords.length} identical cross-country GUID record(s); see report.json\n`,
    );
  }
} finally {
  await rm(stagingDirectory, { recursive: true, force: true });
  await rm(buildingDirectory, { recursive: true, force: true });
}
