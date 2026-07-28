import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { basename, dirname, join, resolve } from 'node:path';
import { createGzip } from 'node:zlib';
import csv from 'csv-parser';
import { classifySubRegion } from '../import_csv.mjs';

const SUPPORTED_COUNTRIES = ['TW', 'JP', 'HK', 'KR', 'MY', 'SG', 'TH', 'VN', 'EG', 'GR', 'IS', 'FI', 'BR', 'GB'];
const PAGE_SIZE = 1_000;
const OUTPUT_DIRECTORY = resolve('dist/postcard-data');

async function loadEnvFile(path) {
  try {
    const content = await readFile(path, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match || process.env[match[1]]) continue;
      let value = match[2];
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      process.env[match[1]] = value;
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}

function argumentValue(name) {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

function argumentValues(name) {
  const prefix = `--${name}=`;
  return process.argv.filter((value) => value.startsWith(prefix)).map((value) => value.slice(prefix.length));
}

function parseCountries() {
  const argument = argumentValue('countries');
  if (!argument) return SUPPORTED_COUNTRIES;
  const countries = argument.split(',').map((value) => value.trim().toUpperCase()).filter(Boolean);
  const unsupported = countries.filter((code) => !SUPPORTED_COUNTRIES.includes(code));
  if (unsupported.length) throw new Error(`Unsupported country codes: ${unsupported.join(', ')}`);
  return countries;
}

async function findCsvFiles() {
  const explicitFiles = argumentValues('csv').map((path) => resolve(path));
  const directory = argumentValue('csv-dir');
  if (!directory) return explicitFiles;
  const directoryPath = resolve(directory);
  const directoryFiles = [];
  const visit = async (currentDirectory) => {
    const entries = await readdir(currentDirectory, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(currentDirectory, entry.name);
      if (entry.isDirectory()) {
        await visit(path);
      } else if (
        entry.isFile()
        && ['portals.csv', 'portals_filtered.csv'].includes(entry.name.toLowerCase())
      ) {
        directoryFiles.push(path);
      }
    }
  };
  await visit(directoryPath);

  const hasFilteredTaiwanCsv = directoryFiles.some(
    (path) => inferCountryCode(path) === 'TW' && basename(path).toLowerCase() === 'portals_filtered.csv',
  );
  const selectedDirectoryFiles = directoryFiles.filter((path) => {
    const name = basename(path).toLowerCase();
    const countryCode = inferCountryCode(path);
    if (name === 'portals_filtered.csv') return countryCode === 'TW';
    return !(countryCode === 'TW' && hasFilteredTaiwanCsv);
  });

  if (hasFilteredTaiwanCsv) {
    process.stdout.write('Taiwan: using portals_filtered.csv as the canonical CSV source\n');
  }
  return [...explicitFiles, ...selectedDirectoryFiles].sort();
}

const DIRECTORY_COUNTRY_CODES = {
  brazil: 'BR',
  egypt: 'EG',
  finland: 'FI',
  greece: 'GR',
  hong_kong: 'HK',
  iceland: 'IS',
  indonesia: 'ID',
  japan: 'JP',
  malaysia: 'MY',
  singapore: 'SG',
  south_korea: 'KR',
  taiwan: 'TW',
  thailand: 'TH',
  uk: 'GB',
  vietnam: 'VN',
};

function inferCountryCode(csvFile) {
  const directoryName = basename(dirname(csvFile)).toLowerCase();
  return DIRECTORY_COUNTRY_CODES[directoryName] ?? '';
}

async function sha256(path) {
  const hash = createHash('sha256');
  const stream = createReadStream(path);
  stream.on('data', (chunk) => hash.update(chunk));
  await once(stream, 'end');
  return hash.digest('hex');
}

function compact(row) {
  return {
    g: row.guid,
    n: row.name,
    la: row.latitude,
    ln: row.longitude,
    i: row.image_url ?? '',
    t: row.tags ?? [],
    s: row.sub_region ?? undefined,
  };
}

function parseCsvTags(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String).map((tag) => tag.trim()).filter(Boolean);
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // Older CSVs do not contain tags; a simple pipe-separated value is also accepted.
  }
  return value.split('|').map((tag) => tag.trim()).filter(Boolean);
}

function mergeTags(...tagLists) {
  return [...new Set(tagLists.flatMap((tags) => parseCsvTags(tags)))];
}

function supabaseHeaders(serviceKey) {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    Accept: 'application/json',
  };
}

async function fetchOverlayRows(baseUrl, serviceKey, table, select, orderColumn, filters = {}) {
  const rows = [];
  let lastValue = '';

  while (true) {
    const params = new URLSearchParams({
      select,
      order: `${orderColumn}.asc`,
      limit: String(PAGE_SIZE),
    });
    for (const [key, value] of Object.entries(filters)) params.set(key, value);
    if (lastValue) params.set(orderColumn, `gt.${lastValue}`);

    const response = await fetch(`${baseUrl}/rest/v1/${table}?${params}`, {
      headers: supabaseHeaders(serviceKey),
    });
    if (!response.ok) throw new Error(`Supabase ${response.status}: ${await response.text()}`);
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error('Supabase returned a non-array response');
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
    lastValue = String(page.at(-1)?.[orderColumn] || '');
    if (!lastValue) throw new Error(`Missing ${orderColumn} while reading ${table}`);
  }

  return rows;
}

async function fetchManualSupabaseRows(baseUrl, serviceKey) {
  return fetchOverlayRows(
    baseUrl,
    serviceKey,
    'manual_postcards',
    'guid,name,latitude,longitude,image_url,tags,sub_region,country_code',
    'guid',
    {
      country_code: 'in.(TW,JP)',
    },
  );
}

async function fetchTagOverrides(baseUrl, serviceKey) {
  const rows = await fetchOverlayRows(
    baseUrl,
    serviceKey,
    'postcard_tag_data',
    'postcard_guid,tags',
    'postcard_guid',
  );
  return new Map(rows.map((row) => [row.postcard_guid, parseCsvTags(row.tags)]));
}

function createBundleWriter(countryCode) {
  const finalPath = join(OUTPUT_DIRECTORY, `${countryCode}.ndjson.gz`);
  const temporaryPath = `${finalPath}.tmp`;
  const output = createWriteStream(temporaryPath);
  const gzip = createGzip({ level: 9 });
  gzip.pipe(output);
  return {
    countryCode,
    finalPath,
    temporaryPath,
    output,
    gzip,
    count: 0,
    csvCount: 0,
    overlayCount: 0,
    seenGuids: new Set(),
    skipped: {
      duplicateGuid: 0,
      missingRequired: 0,
      invalidCoordinates: 0,
      invalidEncoding: 0,
      countryMismatch: 0,
    },
  };
}

async function writeBundleRow(writer, row, source) {
  if (!writer.gzip.write(`${JSON.stringify(compact(row))}\n`)) await once(writer.gzip, 'drain');
  writer.count += 1;
  if (source === 'csv') writer.csvCount += 1;
  if (source === 'overlay') writer.overlayCount += 1;
}

async function writeValidatedCsvRow(writer, row, expectedCountryCode, manualCandidates, tagOverrides) {
  const countryCode = String(row.country_code || expectedCountryCode).trim().toUpperCase();
  if (countryCode !== expectedCountryCode) {
    writer.skipped.countryMismatch += 1;
    return;
  }

  const guid = String(row.guid ?? '').trim();
  const name = String(row.name ?? '').trim();
  const latitude = Number(row.latitude);
  const longitude = Number(row.longitude);
  if (!guid || !name) {
    writer.skipped.missingRequired += 1;
    return;
  }
  if (
    !Number.isFinite(latitude)
    || !Number.isFinite(longitude)
    || latitude < -90
    || latitude > 90
    || longitude < -180
    || longitude > 180
  ) {
    writer.skipped.invalidCoordinates += 1;
    return;
  }
  if (Object.values(row).some((value) => String(value ?? '').includes('\uFFFD'))) {
    writer.skipped.invalidEncoding += 1;
    return;
  }
  if (writer.seenGuids.has(guid)) {
    writer.skipped.duplicateGuid += 1;
    return;
  }

  writer.seenGuids.add(guid);
  manualCandidates?.delete(guid);
  await writeBundleRow(writer, {
    guid,
    name,
    latitude,
    longitude,
    image_url: row.image_url ?? '',
    tags: mergeTags(row.tags, tagOverrides.get(guid)),
    sub_region: classifySubRegion(countryCode, latitude, longitude),
  }, 'csv');
}

async function finishBundle(writer) {
  writer.gzip.end();
  await once(writer.output, 'close');
  await rename(writer.temporaryPath, writer.finalPath);
  const fileStats = await stat(writer.finalPath);
  const checksum = await sha256(writer.finalPath);
  process.stdout.write(
    `${writer.countryCode}: ${writer.count.toLocaleString()} records` +
      (writer.overlayCount ? ` (${writer.csvCount.toLocaleString()} CSV + ${writer.overlayCount.toLocaleString()} overlays)` : '') +
      ` · ${(fileStats.size / 1024 / 1024).toFixed(1)} MB\n`,
  );
  const skippedEntries = Object.entries(writer.skipped).filter(([, count]) => count > 0);
  if (skippedEntries.length > 0) {
    process.stdout.write(
      `  skipped: ${skippedEntries.map(([reason, count]) => `${reason}=${count.toLocaleString()}`).join(', ')}\n`,
    );
  }
  return {
    url: `./${writer.countryCode}.ndjson.gz`,
    count: writer.count,
    sizeBytes: fileStats.size,
    checksum: `sha256:${checksum}`,
    updatedAt: new Date().toISOString(),
  };
}

function csvStream(path) {
  return createReadStream(path).pipe(csv({
    mapHeaders: ({ header }) => header.trim().replace(/^[\u200B-\u200F\uFEFF]/, ''),
  }));
}

async function exportFromCsv(baseUrl, serviceKey, countries, csvFiles) {
  const explicitCountries = Boolean(argumentValue('countries'));
  const fallbackCountry = explicitCountries && countries.length === 1 ? countries[0] : '';
  const countrySet = new Set(countries);
  if (csvFiles.length === 0) throw new Error('CSV mode requires --csv=FILE or --csv-dir=DIRECTORY');

  const [manualRows, tagOverrides] = await Promise.all([
    fetchManualSupabaseRows(baseUrl, serviceKey),
    fetchTagOverrides(baseUrl, serviceKey),
  ]);
  const manualCandidates = new Map([
    ['TW', new Map()],
    ['JP', new Map()],
  ]);
  for (const row of manualRows) manualCandidates.get(row.country_code)?.set(row.guid, row);
  process.stdout.write(
    `Supabase overlays: ${manualRows.length.toLocaleString()} manual postcards, `
      + `${tagOverrides.size.toLocaleString()} tag records\n`,
  );

  const filesByCountry = new Map();
  for (const csvFile of csvFiles) {
    const countryCode = inferCountryCode(csvFile) || fallbackCountry;
    if (!countryCode) {
      throw new Error(`Cannot infer the country for ${csvFile}; pass --countries=XX when using a standalone CSV`);
    }
    if (!countrySet.has(countryCode)) continue;
    const files = filesByCountry.get(countryCode) ?? [];
    files.push(csvFile);
    filesByCountry.set(countryCode, files);
  }

  if (explicitCountries) {
    const missingCsv = countries.filter((countryCode) => !filesByCountry.has(countryCode));
    if (missingCsv.length) throw new Error(`No CSV source found for: ${missingCsv.join(', ')}`);
  }

  const entries = {};
  for (const countryCode of countries) {
    const files = filesByCountry.get(countryCode);
    if (!files) continue;
    const writer = createBundleWriter(countryCode);
    try {
      for (const csvFile of files) {
        process.stdout.write(`Reading ${csvFile}\n`);
        for await (const row of csvStream(csvFile)) {
          await writeValidatedCsvRow(
            writer,
            row,
            countryCode,
            manualCandidates.get(countryCode),
            tagOverrides,
          );
        }
      }

      const candidates = manualCandidates.get(countryCode);
      if (candidates) {
        for (const row of candidates.values()) {
          if (writer.seenGuids.has(row.guid)) continue;
          writer.seenGuids.add(row.guid);
          await writeBundleRow(writer, {
            ...row,
            tags: mergeTags(row.tags, tagOverrides.get(row.guid)),
            sub_region: row.sub_region || classifySubRegion(countryCode, row.latitude, row.longitude),
          }, 'overlay');
        }
      }

      entries[countryCode] = await finishBundle(writer);
    } catch (error) {
      writer.gzip.destroy();
      writer.output.destroy();
      await rm(writer.temporaryPath, { force: true });
      throw error;
    }
  }
  return entries;
}

await loadEnvFile(resolve('.env.local'));
const supabaseUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
}

await mkdir(OUTPUT_DIRECTORY, { recursive: true });
const countries = parseCountries();
const csvFiles = await findCsvFiles();
const manifest = {
  version: new Date().toISOString(),
  format: 'ndjson-v1',
  totalCount: 0,
  countries: {},
};

if (csvFiles.length === 0) {
  throw new Error('A CSV source is required; pass --csv=FILE or --csv-dir=DIRECTORY');
}
const exportedCountries = await exportFromCsv(supabaseUrl, serviceRoleKey, countries, csvFiles);
if (process.argv.includes('--merge-manifest')) {
  try {
    const existingManifest = JSON.parse(
      await readFile(join(OUTPUT_DIRECTORY, 'manifest.json'), 'utf8'),
    );
    manifest.countries = { ...existingManifest.countries, ...exportedCountries };
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    manifest.countries = exportedCountries;
  }
} else {
  manifest.countries = exportedCountries;
}
manifest.totalCount = Object.values(manifest.countries).reduce((sum, entry) => sum + entry.count, 0);

await writeFile(join(OUTPUT_DIRECTORY, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
process.stdout.write(`Manifest written: ${manifest.totalCount.toLocaleString()} total records\n`);

if (!process.argv.includes('--skip-lookup')) {
  process.stdout.write('Building the versioned GUID lookup index\n');
  await import('./export-postcard-lookup.mjs');
}
