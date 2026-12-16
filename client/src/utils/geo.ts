import { Coordinates } from '../types/game';

const EARTH_RADIUS_M = 6371000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Haversine distance between two coordinates in metres.
 */
export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Bearing in degrees (0 = North, 90 = East, 180 = South, 270 = West).
 */
export function bearingDegrees(from: Coordinates, to: Coordinates): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Move a coordinate by delta meters along a bearing (degrees).
 */
export function moveCoordinate(
  origin: Coordinates,
  distanceM: number,
  bearingDeg: number
): Coordinates {
  if (distanceM === 0) return origin;
  const angDist = distanceM / EARTH_RADIUS_M;
  const brng = toRad(bearingDeg);
  const lat1 = toRad(origin.lat);
  const lng1 = toRad(origin.lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angDist) +
      Math.cos(lat1) * Math.sin(angDist) * Math.cos(brng)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angDist) * Math.cos(lat1),
      Math.cos(angDist) - Math.sin(lat1) * Math.sin(lat2)
    );

  return {
    lat: toDeg(lat2),
    lng: toDeg(lng2),
  };
}

/**
 * Offset coordinate by dx (East +) and dy (North +) metres.
 */
export function offsetByMeters(
  origin: Coordinates,
  dxMeters: number,
  dyMeters: number
): Coordinates {
  const dLat = dyMeters / EARTH_RADIUS_M;
  const dLng = dxMeters / (EARTH_RADIUS_M * Math.cos(toRad(origin.lat)));
  return {
    lat: origin.lat + toDeg(dLat),
    lng: origin.lng + toDeg(dLng),
  };
}

/**
 * Random coordinate inside a circle of radiusM centered at center.
 */
export function randomPointInCircle(
  center: Coordinates,
  minRadiusM: number,
  maxRadiusM: number
): Coordinates {
  const angle = Math.random() * 360;
  const r =
    minRadiusM + Math.sqrt(Math.random()) * Math.max(0, maxRadiusM - minRadiusM);
  return moveCoordinate(center, r, angle);
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return '0m';
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)}km`;
  }
  return `${Math.round(meters)}m`;
}

export function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
