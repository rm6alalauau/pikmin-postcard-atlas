import {
  decodePostcardLookupTuple,
  type SharedPostcardSnapshot,
} from './sharedPostcard';

export const DEFAULT_POSTCARD_DATA_MANIFEST_URL =
  'https://data.pikmin-atlas.com/postcard-data/manifest.json';

const LOOKUP_FORMAT = 'guid-shard-json-v1';
const LOOKUP_HASH = 'sha256-prefix-12';
const LOOKUP_SHARD_COUNT = 4_096;
const MAX_MANIFEST_BYTES = 256 * 1024;
const HARD_MAX_SHARD_BYTES = 1024 * 1024;

export interface PostcardLookupConfig {
  format: typeof LOOKUP_FORMAT;
  version: string;
  hash: typeof LOOKUP_HASH;
  shardCount: typeof LOOKUP_SHARD_COUNT;
  totalCount: number;
  sourceTotalCount: number;
  urlTemplate: string;
  maxCompressedBytes: number;
  maxDecodedBytes: number;
}

interface DataManifestWithLookup {
  totalCount?: unknown;
  lookup?: unknown;
}

function absoluteUrl(value: string): URL {
  const fallbackBase = typeof location === 'undefined'
    ? DEFAULT_POSTCARD_DATA_MANIFEST_URL
    : location.href;
  return new URL(value, fallbackBase);
}

function manifestRequestUrl(value: string): URL {
  const url = absoluteUrl(value);
  // Use a dedicated cache key so the first lookup deployment cannot receive an
  // older, already-cached copy of the download manifest.
  url.searchParams.set('lookup-index', '1');
  return url;
}

async function readBoundedBytes(response: Response, maximumBytes: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maximumBytes) throw new Error('Lookup response is too large');
    return bytes;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximumBytes) {
      await reader.cancel('Lookup response is too large');
      throw new Error('Lookup response is too large');
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function readBoundedJson(response: Response, maximumBytes: number): Promise<unknown> {
  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) {
    throw new Error('Lookup response is too large');
  }
  const bytes = await readBoundedBytes(response, maximumBytes);
  const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return JSON.parse(json) as unknown;
}

function validateLookupConfig(
  value: unknown,
  manifestUrl: URL,
  manifestTotalCount: unknown,
): PostcardLookupConfig | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = value as Partial<PostcardLookupConfig>;
  if (
    candidate.format !== LOOKUP_FORMAT
    || candidate.hash !== LOOKUP_HASH
    || candidate.shardCount !== LOOKUP_SHARD_COUNT
    || typeof candidate.version !== 'string'
    || !/^[a-f0-9]{16,64}$/.test(candidate.version)
    || typeof candidate.totalCount !== 'number'
    || !Number.isSafeInteger(candidate.totalCount)
    || candidate.totalCount <= 0
    || typeof candidate.sourceTotalCount !== 'number'
    || !Number.isSafeInteger(candidate.sourceTotalCount)
    || candidate.sourceTotalCount !== manifestTotalCount
    || candidate.totalCount > candidate.sourceTotalCount
    || typeof candidate.urlTemplate !== 'string'
    || candidate.urlTemplate.length > 2_048
    || (candidate.urlTemplate.match(/\{shard\}/g)?.length ?? 0) !== 1
    || typeof candidate.maxCompressedBytes !== 'number'
    || !Number.isSafeInteger(candidate.maxCompressedBytes)
    || candidate.maxCompressedBytes <= 0
    || candidate.maxCompressedBytes > HARD_MAX_SHARD_BYTES
    || typeof candidate.maxDecodedBytes !== 'number'
    || !Number.isSafeInteger(candidate.maxDecodedBytes)
    || candidate.maxDecodedBytes <= 0
    || candidate.maxDecodedBytes > HARD_MAX_SHARD_BYTES
  ) return null;

  const probeUrl = new URL(candidate.urlTemplate.replace('{shard}', '000'), manifestUrl);
  if (probeUrl.origin !== manifestUrl.origin || probeUrl.search || probeUrl.hash) return null;
  return candidate as PostcardLookupConfig;
}

async function fetchLookupConfig(manifestUrlValue: string): Promise<{
  config: PostcardLookupConfig;
  manifestUrl: URL;
} | null> {
  const manifestUrl = manifestRequestUrl(manifestUrlValue);
  const response = await fetch(manifestUrl, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return null;
  const manifest = await readBoundedJson(response, MAX_MANIFEST_BYTES) as DataManifestWithLookup;
  const config = validateLookupConfig(manifest.lookup, manifestUrl, manifest.totalCount);
  return config ? { config, manifestUrl } : null;
}

export async function postcardGuidShard(guid: string): Promise<string> {
  if (!guid || guid.length > 512) throw new Error('Invalid postcard GUID');
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(guid)),
  );
  return ((digest[0] << 4) | (digest[1] >>> 4)).toString(16).padStart(3, '0');
}

export async function fetchPostcardFromLookup(
  guid: string,
  manifestUrlValue = DEFAULT_POSTCARD_DATA_MANIFEST_URL,
): Promise<SharedPostcardSnapshot | null> {
  if (!guid || guid.length > 512) return null;
  const lookup = await fetchLookupConfig(manifestUrlValue);
  if (!lookup) return null;

  const shard = await postcardGuidShard(guid);
  const shardUrl = new URL(
    lookup.config.urlTemplate.replace('{shard}', shard),
    lookup.manifestUrl,
  );
  const response = await fetch(shardUrl, {
    headers: { Accept: 'application/json' },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Postcard lookup failed (${response.status})`);

  const declaredLength = Number(response.headers.get('content-length'));
  if (
    Number.isFinite(declaredLength)
    && declaredLength > (
      response.headers.get('content-encoding')?.includes('gzip')
        ? lookup.config.maxCompressedBytes
        : lookup.config.maxDecodedBytes
    )
  ) throw new Error('Postcard lookup shard is too large');

  const shardValue = await readBoundedJson(response, lookup.config.maxDecodedBytes);
  if (!shardValue || typeof shardValue !== 'object' || Array.isArray(shardValue)) return null;
  if (!Object.prototype.hasOwnProperty.call(shardValue, guid)) return null;
  return decodePostcardLookupTuple(
    (shardValue as Record<string, unknown>)[guid],
    guid,
  );
}
