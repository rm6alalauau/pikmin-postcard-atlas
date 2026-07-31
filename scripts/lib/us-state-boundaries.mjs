import { readFile } from 'node:fs/promises';

function decodeXml(value) {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'");
}

function parseCoordinates(value) {
  return value.trim().split(/\s+/).map((coordinate) => {
    const [longitude, latitude] = coordinate.split(',').map(Number);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new Error(`Invalid Census KML coordinate: ${coordinate}`);
    }
    return [longitude, latitude];
  });
}

function boundsForRing(ring) {
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const [longitude, latitude] of ring) {
    minLat = Math.min(minLat, latitude);
    maxLat = Math.max(maxLat, latitude);
    minLng = Math.min(minLng, longitude);
    maxLng = Math.max(maxLng, longitude);
  }
  return { minLat, maxLat, minLng, maxLng };
}

function mergeBounds(bounds) {
  return bounds.reduce((merged, value) => ({
    minLat: Math.min(merged.minLat, value.minLat),
    maxLat: Math.max(merged.maxLat, value.maxLat),
    minLng: Math.min(merged.minLng, value.minLng),
    maxLng: Math.max(merged.maxLng, value.maxLng),
  }), { minLat: 90, maxLat: -90, minLng: 180, maxLng: -180 });
}

export async function loadUsStateBoundaries(kmlPath) {
  const xml = await readFile(kmlPath, 'utf8');
  const states = [];
  const placemarks = xml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/g);

  for (const placemarkMatch of placemarks) {
    const placemark = placemarkMatch[1];
    const fields = Object.fromEntries(
      [...placemark.matchAll(/<SimpleData name="([^"]+)">([\s\S]*?)<\/SimpleData>/g)]
        .map((match) => [match[1], decodeXml(match[2].trim())]),
    );
    if (!/^[A-Z]{2}$/.test(fields.STUSPS ?? '') || !fields.NAME) continue;

    const polygons = [];
    for (const polygonMatch of placemark.matchAll(/<Polygon\b[^>]*>([\s\S]*?)<\/Polygon>/g)) {
      const polygonXml = polygonMatch[1];
      const outerMatch = polygonXml.match(
        /<outerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/outerBoundaryIs>/,
      );
      if (!outerMatch) continue;
      const outer = parseCoordinates(outerMatch[1]);
      const holes = [...polygonXml.matchAll(
        /<innerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/innerBoundaryIs>/g,
      )].map((match) => parseCoordinates(match[1]));
      polygons.push({ outer, holes, bounds: boundsForRing(outer) });
    }
    if (polygons.length === 0) throw new Error(`Census KML has no polygons for ${fields.NAME}`);
    states.push({
      code: fields.STUSPS,
      name: fields.NAME,
      polygons,
      bounds: mergeBounds(polygons.map((polygon) => polygon.bounds)),
    });
  }

  if (states.length < 56) {
    throw new Error(`Expected at least 56 Census state-level areas, found ${states.length}`);
  }
  return states.sort((left, right) => left.code.localeCompare(right.code));
}

function boundsContain(bounds, latitude, longitude) {
  return latitude >= bounds.minLat && latitude <= bounds.maxLat
    && longitude >= bounds.minLng && longitude <= bounds.maxLng;
}

function ringContains(ring, latitude, longitude) {
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const [currentLng, currentLat] = ring[index];
    const [previousLng, previousLat] = ring[previous];
    const intersects = (currentLat > latitude) !== (previousLat > latitude)
      && longitude < (
        ((previousLng - currentLng) * (latitude - currentLat))
        / (previousLat - currentLat)
        + currentLng
      );
    if (intersects) inside = !inside;
  }
  return inside;
}

export function stateContains(state, latitude, longitude) {
  if (!boundsContain(state.bounds, latitude, longitude)) return false;
  for (const polygon of state.polygons) {
    if (!boundsContain(polygon.bounds, latitude, longitude)) continue;
    if (!ringContains(polygon.outer, latitude, longitude)) continue;
    if (polygon.holes.some((hole) => ringContains(hole, latitude, longitude))) continue;
    return true;
  }
  return false;
}

export function createUsStateClassifier(states) {
  const latitudeBands = Array.from({ length: 90 }, () => []);
  for (const state of states) {
    const firstBand = Math.max(0, Math.floor(state.bounds.minLat + 5));
    const lastBand = Math.min(latitudeBands.length - 1, Math.floor(state.bounds.maxLat + 5));
    for (let band = firstBand; band <= lastBand; band += 1) latitudeBands[band].push(state);
  }

  return (latitude, longitude) => {
    const band = Math.floor(latitude + 5);
    const candidates = latitudeBands[band] ?? states;
    return candidates.find((state) => stateContains(state, latitude, longitude));
  };
}

function approximateDistanceSquared(latitude, longitude, targetLat, targetLng) {
  const longitudeScale = Math.cos(latitude * Math.PI / 180);
  const latitudeDelta = latitude - targetLat;
  const longitudeDelta = (longitude - targetLng) * longitudeScale;
  return latitudeDelta * latitudeDelta + longitudeDelta * longitudeDelta;
}

export function nearestUsState(states, latitude, longitude) {
  const candidates = states.filter((state) => (
    !US_UNAVAILABLE_AREAS.has(state.code)
    && latitude >= state.bounds.minLat - 1
    && latitude <= state.bounds.maxLat + 1
    && longitude >= state.bounds.minLng - 1
    && longitude <= state.bounds.maxLng + 1
  ));
  const searchStates = candidates.length > 0
    ? candidates
    : states.filter((state) => !US_UNAVAILABLE_AREAS.has(state.code));
  let nearestState;
  let nearestDistance = Infinity;

  for (const state of searchStates) {
    for (const polygon of state.polygons) {
      if (
        latitude < polygon.bounds.minLat - 1 || latitude > polygon.bounds.maxLat + 1
        || longitude < polygon.bounds.minLng - 1 || longitude > polygon.bounds.maxLng + 1
      ) continue;
      for (const [targetLng, targetLat] of polygon.outer) {
        const distance = approximateDistanceSquared(
          latitude,
          longitude,
          targetLat,
          targetLng,
        );
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestState = state;
        }
      }
    }
  }
  return nearestState;
}

const ORIGINAL_CRAWL_BOXES = [
  [32.5, 42.0, -124.5, -114.0],
  [40.0, 45.5, -80.0, -71.5],
  [25.8, 36.5, -106.7, -93.5],
  [24.5, 31.0, -87.6, -79.8],
  [42.0, 49.0, -125.0, -116.5],
  [36.0, 49.5, -97.0, -80.0],
  [28.0, 37.0, -93.5, -75.5],
  [31.0, 42.0, -114.0, -102.0],
  [18.5, 22.5, -161.0, -154.5],
];

function originalCrawlContains(latitude, longitude) {
  // The crawler iterates map tiles, so portals a few kilometres past a decimal
  // bbox edge are still covered by the boundary tiles. Match that real tile
  // behaviour instead of treating Census border precision as a data gap.
  const tileEdgeTolerance = 0.05;
  return ORIGINAL_CRAWL_BOXES.some(([minLat, maxLat, minLng, maxLng]) => (
    latitude >= minLat - tileEdgeTolerance && latitude <= maxLat + tileEdgeTolerance
    && longitude >= minLng - tileEdgeTolerance && longitude <= maxLng + tileEdgeTolerance
  ));
}

export function stateFullyCoveredByOriginalCrawl(state) {
  // The original Hawaii crawl intentionally covers the inhabited main islands;
  // Census also assigns the remote Northwestern Hawaiian Islands to HI.
  if (state.code === 'HI') return true;
  for (const polygon of state.polygons) {
    for (const [longitude, latitude] of polygon.outer) {
      if (!originalCrawlContains(latitude, longitude)) return false;
    }
  }

  const latitudeStep = Math.max((state.bounds.maxLat - state.bounds.minLat) / 40, 0.08);
  const longitudeStep = Math.max((state.bounds.maxLng - state.bounds.minLng) / 40, 0.08);
  for (let latitude = state.bounds.minLat; latitude <= state.bounds.maxLat; latitude += latitudeStep) {
    for (let longitude = state.bounds.minLng; longitude <= state.bounds.maxLng; longitude += longitudeStep) {
      if (stateContains(state, latitude, longitude) && !originalCrawlContains(latitude, longitude)) return false;
    }
  }
  return true;
}

export const US_UNAVAILABLE_AREAS = new Set(['AK', 'AS', 'GU', 'MP', 'PR', 'VI']);
