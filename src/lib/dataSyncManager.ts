import 'client-only';

import {
  deleteCountryPostcards,
  getAllSyncMeta,
  putPostcardBatch,
  putSyncMeta,
  type LocalPostcard,
  type SyncMeta,
} from '@/lib/localDB';
import type { PostcardLookupConfig } from '@/lib/postcardLookup';

export const LOCAL_DATA_CHANGED_EVENT = 'pikmin-local-data-changed';
const DEFAULT_MANIFEST_URL = '/postcard-data/manifest.json';
const BATCH_SIZE = 5_000;

export interface ManifestCountry {
  url: string;
  count: number;
  sizeBytes: number;
  checksum?: string;
  updatedAt?: string;
}

export interface PostcardDataManifest {
  version: string;
  format: 'ndjson-v1' | 'v1';
  totalCount: number;
  countries: Record<string, ManifestCountry>;
  lookup?: PostcardLookupConfig;
}

export interface DownloadProgress {
  countryCode: string;
  loadedBytes: number;
  totalBytes: number;
  importedCount: number;
  attempt: number;
}

type CompactPostcard = {
  g?: string;
  n?: string;
  la?: number;
  ln?: number;
  i?: string;
  t?: string[];
  s?: string;
  guid?: string;
  name?: string;
  lat?: number;
  lng?: number;
  latitude?: number;
  longitude?: number;
  image_url?: string;
  tags?: string[];
  sub_region?: string;
  country_code?: string;
};

function announceDataChange(countryCode: string): void {
  window.dispatchEvent(new CustomEvent(LOCAL_DATA_CHANGED_EVENT, { detail: { countryCode } }));
}

function normalizePostcard(value: CompactPostcard, countryCode: string): LocalPostcard {
  const guid = value.g ?? value.guid;
  const name = value.n ?? value.name;
  const lat = value.la ?? value.lat ?? value.latitude;
  const lng = value.ln ?? value.lng ?? value.longitude;
  if (!guid || !name || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('資料包內含缺少 GUID、名稱或座標的紀錄');
  }
  return {
    guid,
    name,
    lat: lat as number,
    lng: lng as number,
    image_url: value.i ?? value.image_url ?? '',
    tags: value.t ?? value.tags ?? [],
    sub_region: value.s ?? value.sub_region,
    country_code: (value.country_code ?? countryCode).toUpperCase(),
  };
}

export function getManifestUrl(): string {
  return process.env.NEXT_PUBLIC_POSTCARD_DATA_MANIFEST_URL || DEFAULT_MANIFEST_URL;
}

export async function fetchManifest(): Promise<PostcardDataManifest> {
  const response = await fetch(getManifestUrl(), { cache: 'no-store' });
  if (!response.ok) throw new Error(`無法讀取資料清單 (${response.status})`);
  const manifest = (await response.json()) as PostcardDataManifest;
  if (!manifest.version || !manifest.countries || !['ndjson-v1', 'v1'].includes(manifest.format)) {
    throw new Error('資料清單格式不正確');
  }
  return manifest;
}

function resolveBundleUrl(bundleUrl: string): string {
  return new URL(bundleUrl, new URL(getManifestUrl(), window.location.href)).toString();
}

async function importNdjsonResponse(
  response: Response,
  countryCode: string,
  attempt: number,
  expectedSize: number,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<number> {
  if (!response.body) throw new Error('下載回應沒有資料內容');

  let loadedBytes = 0;
  let importedCount = 0;
  const headerSize = Number(response.headers.get('content-length')) || expectedSize || 0;
  const browserDecodedGzip = response.headers.get('content-encoding')?.includes('gzip') ?? false;
  const measuredStream = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        loadedBytes += chunk.byteLength;
        onProgress?.({
          countryCode,
          loadedBytes,
          totalBytes: browserDecodedGzip ? 0 : headerSize,
          importedCount,
          attempt,
        });
        controller.enqueue(chunk);
      },
    }),
  );

  let contentStream: ReadableStream<Uint8Array> = measuredStream;
  if (!browserDecodedGzip) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('此瀏覽器不支援 gzip 串流解壓，請更新瀏覽器');
    }
    contentStream = measuredStream.pipeThrough(
      new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>,
    );
  }

  const reader = contentStream.pipeThrough(
    new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>,
  ).getReader();
  let buffer = '';
  let pendingRecordLines: string[] = [];
  let batch: LocalPostcard[] = [];

  const flush = async () => {
    if (batch.length === 0) return;
    await putPostcardBatch(batch);
    importedCount += batch.length;
    batch = [];
    onProgress?.({ countryCode, loadedBytes, totalBytes: headerSize, importedCount, attempt });
  };

  const consumeRecordLine = async (line: string) => {
    if (pendingRecordLines.length === 0 && !line.trim()) return;
    pendingRecordLines.push(line.replace(/\r$/, ''));
    const candidates = pendingRecordLines.length === 1
      ? pendingRecordLines
      : [pendingRecordLines.join('\\n'), pendingRecordLines.join(' ')];
    let parsed: CompactPostcard | undefined;
    for (const candidate of candidates) {
      try {
        parsed = JSON.parse(candidate) as CompactPostcard;
        break;
      } catch {
        // Some historical names contain a literal newline inside a JSON string.
        // Wait for the next physical line, then retry with an escaped newline.
      }
    }
    if (parsed !== undefined) {
      batch.push(normalizePostcard(parsed, countryCode));
      pendingRecordLines = [];
      if (batch.length >= BATCH_SIZE) await flush();
      return;
    }
    if (pendingRecordLines.join('\n').length > 1024 * 1024) {
      throw new Error('明信片資料包含無法解析的超長 NDJSON 紀錄');
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
      await consumeRecordLine(line);
      newline = buffer.indexOf('\n');
    }
  }

  if (buffer) await consumeRecordLine(buffer);
  if (pendingRecordLines.length > 0) throw new Error('明信片 NDJSON 紀錄不完整');
  await flush();
  return importedCount;
}

async function downloadOnce(
  manifest: PostcardDataManifest,
  countryCode: string,
  attempt: number,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<number> {
  const entry = manifest.countries[countryCode];
  if (!entry) throw new Error(`資料清單中沒有 ${countryCode}`);
  const response = await fetch(resolveBundleUrl(entry.url), { cache: 'no-store' });
  if (!response.ok) throw new Error(`下載失敗 (${response.status})`);
  await deleteCountryPostcards(countryCode);
  return importNdjsonResponse(response, countryCode, attempt, entry.sizeBytes, onProgress);
}

export async function downloadCountry(
  manifest: PostcardDataManifest,
  countryCode: string,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<SyncMeta> {
  const normalizedCode = countryCode.toUpperCase();
  const entry = manifest.countries[normalizedCode];
  if (!entry) throw new Error(`不支援的國家代碼：${normalizedCode}`);
  const delays = [0, 2_000, 4_000];
  let lastError: unknown;

  for (let index = 0; index < delays.length; index += 1) {
    if (delays[index]) await new Promise((resolve) => setTimeout(resolve, delays[index]));
    try {
      const count = await downloadOnce(manifest, normalizedCode, index + 1, onProgress);
      if (entry.count > 0 && count !== entry.count) {
        throw new Error(`資料筆數不符：預期 ${entry.count.toLocaleString()}，實際 ${count.toLocaleString()}`);
      }
      const meta: SyncMeta = {
        key: normalizedCode,
        version: entry.checksum || manifest.version,
        count,
        downloadedAt: new Date().toISOString(),
        sizeBytes: entry.sizeBytes,
      };
      await putSyncMeta(meta);
      announceDataChange(normalizedCode);
      return meta;
    } catch (error) {
      lastError = error;
      await deleteCountryPostcards(normalizedCode);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('資料下載失敗');
}

export async function removeCountry(countryCode: string): Promise<void> {
  const normalizedCode = countryCode.toUpperCase();
  await deleteCountryPostcards(normalizedCode);
  announceDataChange(normalizedCode);
}

export async function getDownloadedCountries(): Promise<SyncMeta[]> {
  return getAllSyncMeta();
}

export function hasUpdate(meta: SyncMeta | undefined, manifest: PostcardDataManifest): boolean {
  if (!meta) return false;
  const entry = manifest.countries[meta.key];
  if (!entry) return false;
  const expectedVersion = entry.checksum || manifest.version;
  if (meta.version === expectedVersion || meta.version === manifest.version) return false;

  // 舊版用全域 manifest version 儲存；以時間比對避免新增國家時誤報所有舊資料需更新。
  const downloadedAt = Date.parse(meta.downloadedAt);
  const updatedAt = Date.parse(entry.updatedAt ?? '');
  return !Number.isFinite(downloadedAt)
    || !Number.isFinite(updatedAt)
    || downloadedAt < updatedAt;
}
