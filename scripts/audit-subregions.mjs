import { readFile } from 'node:fs/promises';
import { classifySubRegion } from '../import_csv.mjs';

const COUNTRIES = ['TW', 'JP', 'HK', 'KR', 'MY', 'SG', 'TH', 'VN', 'EG', 'GR', 'IS', 'BR', 'GB'];
const POLYGON_COUNTRIES = new Set(['TW', 'JP', 'KR', 'MY', 'SG', 'GR', 'IS']);
const SAMPLE_SIZE = 1000;

async function loadEnvFile(file) {
  const values = {};
  const content = await readFile(file, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || line.trimStart().startsWith('#')) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
  return values;
}

async function fetchWithRetry(url, headers) {
  let lastError;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const response = await fetch(url, { headers });
      if (response.ok) return response.json();
      lastError = new Error(`Supabase ${response.status}: ${await response.text()}`);
      if (![429, 500, 502, 503, 504].includes(response.status)) throw lastError;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 2 ** attempt * 500));
  }
  throw lastError;
}

async function fetchSample(baseUrl, key, country) {
  const params = new URLSearchParams({
    select: 'guid,latitude,longitude,sub_region',
    country_code: `eq.${country}`,
    limit: String(SAMPLE_SIZE),
  });
  return fetchWithRetry(`${baseUrl}/rest/v1/postcards?${params}`, {
    apikey: key,
    Authorization: `Bearer ${key}`,
    Accept: 'application/json',
  });
}

const env = await loadEnvFile('.env.local');
const baseUrl = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!baseUrl || !serviceKey) throw new Error('Supabase URL/service role key missing from .env.local');

const results = [];
for (const country of COUNTRIES) {
  const sample = await fetchSample(baseUrl, serviceKey, country);
  const rows = new Map(sample.map((row) => [row.guid, row]));
  let matched = 0;
  let mismatched = 0;
  let storedNull = 0;
  let predictedNull = 0;
  let manualMismatched = 0;
  let standardMismatched = 0;
  const manualExamples = [];
  const standardExamples = [];
  for (const row of rows.values()) {
    const predicted = classifySubRegion(country, Number(row.latitude), Number(row.longitude));
    if (row.sub_region == null) storedNull += 1;
    if (predicted == null) predictedNull += 1;
    if (predicted === row.sub_region) {
      matched += 1;
    } else {
      mismatched += 1;
      const isManual = row.guid.startsWith('manual_');
      if (isManual) manualMismatched += 1;
      else standardMismatched += 1;
      const examples = isManual ? manualExamples : standardExamples;
      if (examples.length < 5) {
        examples.push({
          guid: row.guid,
          latitude: row.latitude,
          longitude: row.longitude,
          stored: row.sub_region,
          predicted,
        });
      }
    }
  }
  results.push({
    country,
    method: POLYGON_COUNTRIES.has(country) ? 'GADM polygon' : 'nearest center',
    sampled: rows.size,
    matched,
    mismatched,
    matchRate: rows.size ? Number((matched / rows.size * 100).toFixed(2)) : 0,
    storedNull,
    predictedNull,
    manualMismatched,
    standardMismatched,
    manualExamples,
    standardExamples,
  });
}

console.log('country\tmethod\tsampled\tmatched\tmismatched\tmatch_rate');
for (const result of results) {
  console.log(
    `${result.country}\t${result.method}\t${result.sampled}\t${result.matched}\t` +
    `${result.mismatched}\t${result.matchRate}%`,
  );
}
const mismatches = results.filter((result) => result.mismatched > 0);
if (mismatches.length) {
  console.log('\nMismatch examples:');
  console.log(JSON.stringify(mismatches, null, 2));
}
