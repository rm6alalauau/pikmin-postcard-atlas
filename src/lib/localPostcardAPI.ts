import 'client-only';

import type { Postcard } from '@/types';
import { haversineMeters } from '@/lib/geoUtils';
import {
  countLocalPostcards,
  getAllLocalTags,
  getLocalPostcard,
  getLocalPostcardsInBounds,
  getRandomLocalPostcards,
  searchLocalPostcards,
} from '@/lib/localDB';

export async function fetchNearbyPostcards(
  userLat: number,
  userLng: number,
  radiusM: number,
  limit = 300,
): Promise<(Postcard & { distance_m: number; holder_count: number })[]> {
  const latitudeDelta = radiusM / 111_320;
  const longitudeScale = Math.max(Math.cos((userLat * Math.PI) / 180), 0.01);
  const longitudeDelta = radiusM / (111_320 * longitudeScale);
  const candidates = await getLocalPostcardsInBounds({
    minLat: userLat - latitudeDelta,
    maxLat: userLat + latitudeDelta,
    minLng: userLng - longitudeDelta,
    maxLng: userLng + longitudeDelta,
  });

  const nearby = candidates
    .map((postcard) => ({
      ...postcard,
      distance_m: haversineMeters(userLat, userLng, postcard.lat, postcard.lng),
      holder_count: 0,
    }))
    .filter((postcard) => postcard.distance_m <= radiusM)
    .sort((a, b) => a.distance_m - b.distance_m);

  return limit < 0 ? nearby : nearby.slice(0, limit);
}

export async function fetchRandomPostcards(params?: {
  limit?: number;
  tag?: string | null;
  minLat?: number;
  maxLat?: number;
  minLng?: number;
  maxLng?: number;
  countryCode?: string | null;
  subRegion?: string | null;
}): Promise<Postcard[]> {
  return getRandomLocalPostcards(
    {
      tag: params?.tag,
      minLat: params?.minLat,
      maxLat: params?.maxLat,
      minLng: params?.minLng,
      maxLng: params?.maxLng,
      countryCode: params?.countryCode,
      subRegion: params?.subRegion,
    },
    params?.limit ?? 50,
  );
}

export async function fetchAllPostcards(): Promise<Postcard[]> {
  return fetchRandomPostcards({ limit: 5000 });
}

export async function fetchAllTags(countryCode?: string): Promise<string[]> {
  return getAllLocalTags(countryCode);
}

export async function searchPostcards(params: {
  keyword: string;
  limit?: number;
  exactMatch?: boolean;
  minLat?: number;
  maxLat?: number;
  minLng?: number;
  maxLng?: number;
  countryCode?: string | null;
}): Promise<Postcard[]> {
  return searchLocalPostcards(
    params.keyword,
    {
      minLat: params.minLat,
      maxLat: params.maxLat,
      minLng: params.minLng,
      maxLng: params.maxLng,
      countryCode: params.countryCode,
    },
    params.limit ?? 50,
    params.exactMatch,
  );
}

export async function fetchPostcardByGuid(guid: string): Promise<Postcard | null> {
  return getLocalPostcard(guid);
}

export async function fetchPostcardCount(countryCode?: string): Promise<number> {
  return countLocalPostcards(countryCode);
}
