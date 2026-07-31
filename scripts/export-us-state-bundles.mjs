import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { basename, join, relative, resolve, sep } from 'node:path';
import { createGzip } from 'node:zlib';
import csv from 'csv-parser';
import {
  createUsStateClassifier,
  loadUsStateBoundaries,
  nearestUsState,
  stateFullyCoveredByOriginalCrawl,
  US_UNAVAILABLE_AREAS,
} from './lib/us-state-boundaries.mjs';

const OUTPUT_DIRECTORY = resolve('dist/postcard-data');
const MAX_TEXT_LENGTH = 8_192;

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
    throw new Error(`Unsafe generated path: ${child}`);
  }
}

async function sha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

function containsUnsafeText(value) {
  return /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffd]/u.test(value);
}

function compact(row) {
  return {
    g: row.guid,
    n: row.name,
    la: row.latitude,
    ln: row.longitude,
    i: row.image_url,
    t: [],
    s: row.sub_region,
  };
}

function createWriter(outputRoot, state) {
  const finalPath = join(outputRoot, `${state.code}.ndjson.gz`);
  const temporaryPath = `${finalPath}.tmp`;
  const output = createWriteStream(temporaryPath);
  const gzip = createGzip({ level: 9 });
  gzip.pipe(output);
  return { state, finalPath, temporaryPath, output, gzip, count: 0 };
}

async function closeWriter(writer) {
  writer.gzip.end();
  await once(writer.output, 'close');
  await rename(writer.temporaryPath, writer.finalPath);
  const fileStats = await stat(writer.finalPath);
  return {
    url: `./US/${writer.state.code}.ndjson.gz`,
    count: writer.count,
    sizeBytes: fileStats.size,
    checksum: `sha256:${await sha256(writer.finalPath)}`,
  };
}

function csvStream(path) {
  return createReadStream(path).pipe(csv({
    mapHeaders: ({ header }) => header.trim().replace(/^[\u200B-\u200F\uFEFF]/, ''),
  }));
}

const dataDirectory = resolve(argumentValue('data-dir') ?? OUTPUT_DIRECTORY);
const csvFiles = argumentValues('csv').map((path) => resolve(path));
const boundariesPath = resolve(argumentValue('boundaries') ?? '');
const coverage = argumentValue('coverage') ?? 'partial';
if (csvFiles.length === 0) throw new Error('Pass at least one --csv=FILE');
if (!argumentValue('boundaries')) {
  throw new Error(
    'Pass --boundaries=OFFICIAL_CENSUS_KML (2025 state 500k KML from '
      + 'https://www.census.gov/geographies/mapping-files/2025/geo/carto-boundary-file.html)',
  );
}
if (!['partial', 'complete-conus'].includes(coverage)) {
  throw new Error('Coverage must be partial or complete-conus');
}

const states = await loadUsStateBoundaries(boundariesPath);
const classifyState = createUsStateClassifier(states);
const usDirectory = join(dataDirectory, 'US');
ensureChildPath(dataDirectory, usDirectory);
await mkdir(usDirectory, { recursive: true });
const writers = new Map(states.map((state) => [state.code, createWriter(usDirectory, state)]));
const seenGuids = new Set();
const skipped = {
  duplicateGuid: 0,
  missingRequired: 0,
  invalidCoordinates: 0,
  invalidEncoding: 0,
  countryMismatch: 0,
  outsideStateBoundaries: 0,
};
const nearestAssignments = new Map();

try {
  for (const csvFile of csvFiles) {
    process.stdout.write(`Reading ${csvFile}\n`);
    for await (const row of csvStream(csvFile)) {
      const countryCode = String(row.country_code ?? 'US').trim().toUpperCase();
      if (countryCode !== 'US') {
        skipped.countryMismatch += 1;
        continue;
      }
      const guid = String(row.guid ?? '').trim();
      const name = String(row.name ?? '').trim();
      const latitude = Number(row.latitude);
      const longitude = Number(row.longitude);
      const imageUrl = String(row.image_url ?? '').trim();
      if (!guid || !name) {
        skipped.missingRequired += 1;
        continue;
      }
      if (
        !Number.isFinite(latitude) || !Number.isFinite(longitude)
        || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180
      ) {
        skipped.invalidCoordinates += 1;
        continue;
      }
      if (
        guid.length > 512 || name.length > MAX_TEXT_LENGTH || imageUrl.length > MAX_TEXT_LENGTH
        || containsUnsafeText(guid) || containsUnsafeText(name) || containsUnsafeText(imageUrl)
      ) {
        skipped.invalidEncoding += 1;
        continue;
      }
      if (seenGuids.has(guid)) {
        skipped.duplicateGuid += 1;
        continue;
      }
      let state = classifyState(latitude, longitude);
      if (!state) {
        skipped.outsideStateBoundaries += 1;
        state = nearestUsState(states, latitude, longitude);
        if (!state) continue;
        nearestAssignments.set(state.code, (nearestAssignments.get(state.code) ?? 0) + 1);
      }
      const writer = writers.get(state.code);
      const value = compact({
        guid,
        name,
        latitude,
        longitude,
        image_url: imageUrl,
        sub_region: state.name,
      });
      if (!writer.gzip.write(`${JSON.stringify(value)}\n`)) await once(writer.gzip, 'drain');
      writer.count += 1;
      seenGuids.add(guid);
    }
  }

  const generatedAt = new Date().toISOString();
  const parts = {};
  for (const state of states) {
    const writer = writers.get(state.code);
    const unavailable = US_UNAVAILABLE_AREAS.has(state.code);
    const available = !unavailable && (
      coverage === 'complete-conus' || stateFullyCoveredByOriginalCrawl(state)
    );
    if (writer.count > 0) {
      const artifact = await closeWriter(writer);
      parts[state.code] = {
        name: state.name,
        nameKey: `subregion.us.${state.code.toLowerCase()}`,
        status: available ? 'available' : (unavailable ? 'unavailable' : 'in_progress'),
        ...artifact,
        updatedAt: generatedAt,
      };
    } else {
      writer.gzip.destroy();
      writer.output.destroy();
      await rm(writer.temporaryPath, { force: true });
      parts[state.code] = {
        name: state.name,
        nameKey: `subregion.us.${state.code.toLowerCase()}`,
        status: unavailable ? 'unavailable' : (available ? 'available' : 'in_progress'),
        count: 0,
        sizeBytes: 0,
        updatedAt: generatedAt,
      };
    }
  }

  const manifestPath = join(dataDirectory, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  delete manifest.lookup;
  const entries = Object.values(parts);
  manifest.version = generatedAt;
  manifest.countries.US = {
    count: entries.reduce((sum, entry) => sum + entry.count, 0),
    sizeBytes: entries.reduce((sum, entry) => sum + entry.sizeBytes, 0),
    updatedAt: generatedAt,
    parts,
  };
  manifest.totalCount = Object.values(manifest.countries)
    .reduce((sum, entry) => sum + entry.count, 0);
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const clientMetadata = states.map((state) => ({
    code: state.code,
    name: state.name,
    nameKey: `subregion.us.${state.code.toLowerCase()}`,
    center: [
      (state.bounds.minLat + state.bounds.maxLat) / 2,
      (state.bounds.minLng + state.bounds.maxLng) / 2,
    ],
    ...state.bounds,
  }));
  const clientMetadataPath = resolve('src/data/us-states.json');
  await mkdir(resolve('src/data'), { recursive: true });
  await writeFile(clientMetadataPath, `${JSON.stringify(clientMetadata, null, 2)}\n`, 'utf8');

  const statuses = Object.values(parts).reduce((counts, part) => {
    counts[part.status] = (counts[part.status] ?? 0) + 1;
    return counts;
  }, {});
  process.stdout.write(
    `US: ${manifest.countries.US.count.toLocaleString()} records, `
      + `${(manifest.countries.US.sizeBytes / 1024 / 1024).toFixed(1)} MiB, `
      + `${JSON.stringify(statuses)}\n`,
  );
  const skippedEntries = Object.entries(skipped).filter(([, count]) => count > 0);
  if (skippedEntries.length > 0) {
    process.stdout.write(`Skipped: ${skippedEntries.map(([key, count]) => `${key}=${count.toLocaleString()}`).join(', ')}\n`);
  }
  if (nearestAssignments.size > 0) {
    process.stdout.write(
      `Nearest-state fallback: ${[...nearestAssignments.entries()]
        .sort((left, right) => right[1] - left[1])
        .map(([code, count]) => `${code}=${count.toLocaleString()}`)
        .join(', ')}\n`,
    );
  }
  process.stdout.write(`Source files: ${csvFiles.map((path) => basename(path)).join(', ')}\n`);
} catch (error) {
  await Promise.all([...writers.values()].map(async (writer) => {
    writer.gzip.destroy();
    writer.output.destroy();
    await rm(writer.temporaryPath, { force: true });
  }));
  throw error;
}

if (!process.argv.includes('--skip-lookup')) {
  process.stdout.write('Building the versioned GUID lookup index\n');
  await import('./export-postcard-lookup.mjs');
}
