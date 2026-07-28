const SNAPSHOT_VERSION = 1;
const MAX_ENCODED_LENGTH = 16_384;
const MAX_GUID_LENGTH = 512;
const MAX_NAME_LENGTH = 512;
const MAX_IMAGE_URL_LENGTH = 4_096;
const MAX_TAGS = 50;
const MAX_TAG_LENGTH = 100;
const MAX_SUB_REGION_LENGTH = 256;

export interface SharedPostcardSnapshot {
  guid: string;
  name: string;
  lat: number;
  lng: number;
  image_url: string;
  tags: string[];
  country_code?: string;
  sub_region?: string;
}

export type PostcardLookupTuple = [
  name: string,
  latitude: number,
  longitude: number,
  imageUrl: string,
  tags: string[],
  countryCode: string,
  subRegion: string,
];

type SnapshotV1 = [
  version: 1,
  name: string,
  latitude: number,
  longitude: number,
  imageUrl: string,
  tags: string[],
  countryCode: string,
  subRegion: string,
];

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function decodeBase64Url(value: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid base64url');
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function isValidImageUrl(value: string): boolean {
  // A small number of source records legitimately have no image URL. They can
  // still be opened by name/coordinates and should not break legacy links.
  if (value === '') return true;
  if (value.length > MAX_IMAGE_URL_LENGTH) return false;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export function decodePostcardLookupTuple(
  value: unknown,
  guid: string,
): SharedPostcardSnapshot | null {
  if (
    !guid
    || guid.length > MAX_GUID_LENGTH
    || !Array.isArray(value)
    || value.length !== 7
  ) return null;

  const [name, lat, lng, imageUrl, tags, countryCodeValue, subRegionValue] = value;
  if (
    typeof name !== 'string'
    || name.length === 0
    || name.length > MAX_NAME_LENGTH
    || typeof lat !== 'number'
    || !Number.isFinite(lat)
    || lat < -90
    || lat > 90
    || typeof lng !== 'number'
    || !Number.isFinite(lng)
    || lng < -180
    || lng > 180
    || typeof imageUrl !== 'string'
    || !isValidImageUrl(imageUrl)
    || !Array.isArray(tags)
    || tags.length > MAX_TAGS
    || tags.some((tag) => typeof tag !== 'string' || tag.length > MAX_TAG_LENGTH)
    || typeof countryCodeValue !== 'string'
    || (countryCodeValue !== '' && !/^[A-Z]{2}$/.test(countryCodeValue))
    || typeof subRegionValue !== 'string'
    || subRegionValue.length > MAX_SUB_REGION_LENGTH
  ) {
    return null;
  }

  const countryCode = countryCodeValue || undefined;
  const subRegion = subRegionValue || undefined;
  return {
    guid,
    name,
    lat,
    lng,
    image_url: imageUrl,
    tags: [...tags],
    ...(countryCode ? { country_code: countryCode } : {}),
    ...(subRegion ? { sub_region: subRegion } : {}),
  };
}

export function encodePostcardSnapshot(postcard: SharedPostcardSnapshot): string {
  const payload: SnapshotV1 = [
    SNAPSHOT_VERSION,
    postcard.name,
    postcard.lat,
    postcard.lng,
    postcard.image_url,
    postcard.tags,
    postcard.country_code ?? '',
    postcard.sub_region ?? '',
  ];
  const encoded = encodeBase64Url(JSON.stringify(payload));
  if (encoded.length > MAX_ENCODED_LENGTH) {
    throw new Error('Postcard share snapshot is too large');
  }
  if (!decodePostcardSnapshot(encoded, postcard.guid)) {
    throw new Error('Postcard contains invalid share snapshot data');
  }
  return encoded;
}

export function decodePostcardSnapshot(
  encoded: string | null | undefined,
  guid: string,
): SharedPostcardSnapshot | null {
  if (
    !encoded
    || !guid
    || guid.length > MAX_GUID_LENGTH
    || encoded.length > MAX_ENCODED_LENGTH
  ) return null;

  try {
    const value: unknown = JSON.parse(decodeBase64Url(encoded));
    if (!Array.isArray(value) || value.length !== 8 || value[0] !== SNAPSHOT_VERSION) {
      return null;
    }

    return decodePostcardLookupTuple(value.slice(1), guid);
  } catch {
    return null;
  }
}
