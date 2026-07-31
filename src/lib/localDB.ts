import 'client-only';

import type { Postcard } from '@/types';

const DB_NAME = 'PikminPostcardHub';
const DB_VERSION = 1;
const POSTCARDS_STORE = 'postcards';
const SYNC_META_STORE = 'sync_meta';

export interface LocalPostcard extends Postcard {
  country_code: string;
  sub_region?: string;
}

export interface SyncMeta {
  key: string;
  version: string;
  count: number;
  downloadedAt: string;
  sizeBytes: number;
}

export interface LocalPostcardFilter {
  countryCode?: string | null;
  subRegion?: string | null;
  tag?: string | null;
  minLat?: number;
  maxLat?: number;
  minLng?: number;
  maxLng?: number;
}

let databasePromise: Promise<IDBDatabase> | null = null;

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export function openLocalDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('此瀏覽器不支援 IndexedDB'));
  }
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(POSTCARDS_STORE)) {
        const postcards = db.createObjectStore(POSTCARDS_STORE, { keyPath: 'guid' });
        postcards.createIndex('by-country', 'country_code', { unique: false });
        postcards.createIndex('by-country-sub-region', ['country_code', 'sub_region'], { unique: false });
        postcards.createIndex('by-lat', 'lat', { unique: false });
      }
      if (!db.objectStoreNames.contains(SYNC_META_STORE)) {
        db.createObjectStore(SYNC_META_STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      databasePromise = null;
      reject(request.error ?? new Error('無法開啟本地資料庫'));
    };
  });

  return databasePromise;
}

export async function putPostcardBatch(postcards: LocalPostcard[]): Promise<void> {
  if (postcards.length === 0) return;
  const db = await openLocalDB();
  const transaction = db.transaction(POSTCARDS_STORE, 'readwrite');
  const store = transaction.objectStore(POSTCARDS_STORE);
  for (const postcard of postcards) store.put(postcard);
  await transactionDone(transaction);
}

export async function getLocalPostcard(guid: string): Promise<LocalPostcard | null> {
  const db = await openLocalDB();
  const transaction = db.transaction(POSTCARDS_STORE, 'readonly');
  const value = await requestResult(transaction.objectStore(POSTCARDS_STORE).get(guid));
  return (value as LocalPostcard | undefined) ?? null;
}

function matchesFilter(postcard: LocalPostcard, filter: LocalPostcardFilter): boolean {
  if (filter.countryCode && postcard.country_code !== filter.countryCode) return false;
  if (filter.subRegion && postcard.sub_region !== filter.subRegion) return false;
  if (filter.tag && !postcard.tags.includes(filter.tag)) return false;
  if (filter.minLat !== undefined && postcard.lat < filter.minLat) return false;
  if (filter.maxLat !== undefined && postcard.lat > filter.maxLat) return false;
  if (filter.minLng !== undefined && postcard.lng < filter.minLng) return false;
  if (filter.maxLng !== undefined && postcard.lng > filter.maxLng) return false;
  return true;
}

async function scanPostcards(
  filter: LocalPostcardFilter,
  visit: (postcard: LocalPostcard) => boolean | void,
): Promise<void> {
  const db = await openLocalDB();
  const transaction = db.transaction(POSTCARDS_STORE, 'readonly');
  const store = transaction.objectStore(POSTCARDS_STORE);
  let request: IDBRequest<IDBCursorWithValue | null>;

  if (filter.countryCode && filter.subRegion) {
    request = store.index('by-country-sub-region').openCursor(
      IDBKeyRange.only([filter.countryCode, filter.subRegion]),
    );
  } else if (filter.countryCode) {
    request = store.index('by-country').openCursor(IDBKeyRange.only(filter.countryCode));
  } else if (filter.minLat !== undefined || filter.maxLat !== undefined) {
    const lower = filter.minLat ?? -90;
    const upper = filter.maxLat ?? 90;
    request = store.index('by-lat').openCursor(IDBKeyRange.bound(lower, upper));
  } else {
    request = store.openCursor();
  }

  await new Promise<void>((resolve, reject) => {
    request.onerror = () => reject(request.error ?? new Error('本地資料查詢失敗'));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve();
        return;
      }
      const postcard = cursor.value as LocalPostcard;
      if (matchesFilter(postcard, filter) && visit(postcard) === false) {
        resolve();
        return;
      }
      cursor.continue();
    };
  });
}

export async function getRandomLocalPostcards(
  filter: LocalPostcardFilter,
  limit: number,
): Promise<LocalPostcard[]> {
  if (limit <= 0) return [];
  const sample: LocalPostcard[] = [];
  let seen = 0;
  await scanPostcards(filter, (postcard) => {
    seen += 1;
    if (sample.length < limit) {
      sample.push(postcard);
    } else {
      const index = Math.floor(Math.random() * seen);
      if (index < limit) sample[index] = postcard;
    }
  });
  return sample.sort(() => Math.random() - 0.5);
}

export async function searchLocalPostcards(
  keyword: string,
  filter: LocalPostcardFilter,
  limit: number,
  exactMatch = false,
): Promise<LocalPostcard[]> {
  const normalizedKeyword = keyword.trim().toLocaleLowerCase();
  if (!normalizedKeyword || limit <= 0) return [];
  const matches: LocalPostcard[] = [];
  await scanPostcards(filter, (postcard) => {
    const name = postcard.name.toLocaleLowerCase();
    if (exactMatch ? name === normalizedKeyword : name.includes(normalizedKeyword)) {
      matches.push(postcard);
      if (matches.length >= limit) return false;
    }
  });
  return matches;
}

export async function getLocalPostcardsInBounds(filter: LocalPostcardFilter): Promise<LocalPostcard[]> {
  const matches: LocalPostcard[] = [];
  await scanPostcards(filter, (postcard) => {
    matches.push(postcard);
  });
  return matches;
}

export async function getAllLocalTags(countryCode?: string): Promise<string[]> {
  const tags = new Set<string>();
  await scanPostcards({ countryCode }, (postcard) => {
    for (const tag of postcard.tags) tags.add(tag);
  });
  return [...tags].sort((a, b) => a.localeCompare(b));
}

export async function countLocalPostcards(countryCode?: string): Promise<number> {
  const db = await openLocalDB();
  const transaction = db.transaction(POSTCARDS_STORE, 'readonly');
  const store = transaction.objectStore(POSTCARDS_STORE);
  const request = countryCode
    ? store.index('by-country').count(IDBKeyRange.only(countryCode))
    : store.count();
  return requestResult(request);
}

export async function deleteCountryPostcards(countryCode: string): Promise<void> {
  const db = await openLocalDB();
  const transaction = db.transaction([POSTCARDS_STORE, SYNC_META_STORE], 'readwrite');
  const index = transaction.objectStore(POSTCARDS_STORE).index('by-country');
  const request = index.openKeyCursor(IDBKeyRange.only(countryCode));
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    transaction.objectStore(POSTCARDS_STORE).delete(cursor.primaryKey);
    cursor.continue();
  };
  const syncStore = transaction.objectStore(SYNC_META_STORE);
  const syncRequest = syncStore.openKeyCursor();
  syncRequest.onsuccess = () => {
    const cursor = syncRequest.result;
    if (!cursor) return;
    const key = String(cursor.primaryKey);
    if (key === countryCode || key.startsWith(`${countryCode}:`)) syncStore.delete(cursor.primaryKey);
    cursor.continue();
  };
  await transactionDone(transaction);
}

export async function deleteCountrySubRegionPostcards(
  countryCode: string,
  subRegion: string,
  syncKey: string,
): Promise<void> {
  const db = await openLocalDB();
  const transaction = db.transaction([POSTCARDS_STORE, SYNC_META_STORE], 'readwrite');
  const index = transaction.objectStore(POSTCARDS_STORE).index('by-country-sub-region');
  const request = index.openKeyCursor(IDBKeyRange.only([countryCode, subRegion]));
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    transaction.objectStore(POSTCARDS_STORE).delete(cursor.primaryKey);
    cursor.continue();
  };
  transaction.objectStore(SYNC_META_STORE).delete(syncKey);
  await transactionDone(transaction);
}

export async function getSyncMeta(countryCode: string): Promise<SyncMeta | null> {
  const db = await openLocalDB();
  const transaction = db.transaction(SYNC_META_STORE, 'readonly');
  const value = await requestResult(transaction.objectStore(SYNC_META_STORE).get(countryCode));
  return (value as SyncMeta | undefined) ?? null;
}

export async function getAllSyncMeta(): Promise<SyncMeta[]> {
  const db = await openLocalDB();
  const transaction = db.transaction(SYNC_META_STORE, 'readonly');
  return requestResult(transaction.objectStore(SYNC_META_STORE).getAll()) as Promise<SyncMeta[]>;
}

export async function putSyncMeta(meta: SyncMeta): Promise<void> {
  const db = await openLocalDB();
  const transaction = db.transaction(SYNC_META_STORE, 'readwrite');
  transaction.objectStore(SYNC_META_STORE).put(meta);
  await transactionDone(transaction);
}
