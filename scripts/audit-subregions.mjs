import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { createGunzip } from 'node:zlib';
import { classifySubRegion } from '../import_csv.mjs';

const COUNTRIES = ['TW', 'JP', 'HK', 'KR', 'MY', 'SG', 'TH', 'VN', 'EG', 'GR', 'IS', 'FI', 'BR', 'GB'];
const POLYGON_COUNTRIES = new Set(['TW', 'JP', 'KR', 'MY', 'SG', 'GR', 'IS', 'FI']);
const SAMPLE_SIZE = 1000;
const DATA_DIRECTORY = resolve(process.argv[2] || 'dist/postcard-data');

async function readSample(country) {
  const lines = createInterface({
    input: createReadStream(resolve(DATA_DIRECTORY, `${country}.ndjson.gz`)).pipe(createGunzip()),
    crlfDelay: Infinity,
  });
  const rows = [];
  for await (const line of lines) {
    if (!line.trim()) continue;
    rows.push(JSON.parse(line));
    if (rows.length >= SAMPLE_SIZE) break;
  }
  lines.close();
  return rows;
}

const results = [];
for (const country of COUNTRIES) {
  const sample = await readSample(country);
  let matched = 0;
  let mismatched = 0;
  const examples = [];
  for (const row of sample) {
    const predicted = classifySubRegion(country, Number(row.la), Number(row.ln));
    if (predicted === row.s) {
      matched += 1;
    } else {
      mismatched += 1;
      if (examples.length < 5) {
        examples.push({ guid: row.g, latitude: row.la, longitude: row.ln, stored: row.s, predicted });
      }
    }
  }
  results.push({
    country,
    method: POLYGON_COUNTRIES.has(country) ? 'GADM polygon' : 'nearest center',
    sampled: sample.length,
    matched,
    mismatched,
    matchRate: sample.length ? Number((matched / sample.length * 100).toFixed(2)) : 0,
    examples,
  });
}

console.log('country\tmethod\tsampled\tmatched\tmismatched\tmatch_rate');
for (const result of results) {
  console.log(
    `${result.country}\t${result.method}\t${result.sampled}\t${result.matched}\t`
      + `${result.mismatched}\t${result.matchRate}%`,
  );
}
const mismatches = results.filter((result) => result.mismatched > 0);
if (mismatches.length) {
  console.log('\nMismatch examples:');
  console.log(JSON.stringify(mismatches, null, 2));
}
