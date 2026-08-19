import { AIRPORTS } from "./catalog";

const R = 6371;

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function airportDistanceKm(a: string, b: string): number {
  const A = AIRPORTS.find((x) => x.id === a);
  const B = AIRPORTS.find((x) => x.id === b);
  if (!A || !B) return 0;
  return haversineKm(A.lat, A.lon, B.lat, B.lon);
}

/** Equirectangular: x in [0,w], y in [0,h]. */
export function project(
  lat: number,
  lon: number,
  w: number,
  h: number,
): { x: number; y: number } {
  return {
    x: ((lon + 180) / 360) * w,
    y: ((90 - lat) / 180) * h,
  };
}

export function unproject(
  x: number,
  y: number,
  w: number,
  h: number,
): { lat: number; lon: number } {
  return {
    lon: (x / w) * 360 - 180,
    lat: 90 - (y / h) * 180,
  };
}

/** Interpolate along a great-circle (slerp on sphere). */
export function greatCircle(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  t: number,
): { lat: number; lon: number; heading: number } {
  const φ1 = (lat1 * Math.PI) / 180;
  const λ1 = (lon1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const λ2 = (lon2 * Math.PI) / 180;
  const d = haversineKm(lat1, lon1, lat2, lon2) / R;
  if (d < 1e-6) return { lat: lat1, lon: lon1, heading: 0 };

  const a = Math.sin((1 - t) * d) / Math.sin(d);
  const b = Math.sin(t * d) / Math.sin(d);
  const x = a * Math.cos(φ1) * Math.cos(λ1) + b * Math.cos(φ2) * Math.cos(λ2);
  const y = a * Math.cos(φ1) * Math.sin(λ1) + b * Math.cos(φ2) * Math.sin(λ2);
  const z = a * Math.sin(φ1) + b * Math.sin(φ2);
  const φ = Math.atan2(z, Math.sqrt(x * x + y * y));
  const λ = Math.atan2(y, x);

  const yH = Math.sin(λ2 - λ1) * Math.cos(φ2);
  const xH =
    Math.cos(φ1) * Math.sin(φ2) -
    Math.sin(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1);
  const heading = (Math.atan2(yH, xH) * 180) / Math.PI;

  return {
    lat: (φ * 180) / Math.PI,
    lon: (λ * 180) / Math.PI,
    heading: (heading + 360) % 360,
  };
}

export function headingAt(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  t: number,
): number {
  const a = greatCircle(lat1, lon1, lat2, lon2, Math.max(0, t - 0.002));
  const b = greatCircle(lat1, lon1, lat2, lon2, Math.min(1, t + 0.002));
  const w = 1000;
  const p1 = project(a.lat, a.lon, w, 500);
  const p2 = project(b.lat, b.lon, w, 500);
  let dx = p2.x - p1.x;
  if (dx > w / 2) dx -= w;
  if (dx < -w / 2) dx += w;
  return Math.atan2(p2.y - p1.y, dx);
}

/** Great-circle samples in map pixels, split when the path crosses the antimeridian. */
export function projectedArc(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  w: number,
  h: number,
  steps = 40,
): { x: number; y: number }[][] {
  const segs: { x: number; y: number }[][] = [[]];
  let prev: { x: number; y: number } | null = null;
  for (let i = 0; i <= steps; i++) {
    const g = greatCircle(lat1, lon1, lat2, lon2, i / steps);
    const p = project(g.lat, g.lon, w, h);
    if (prev && Math.abs(p.x - prev.x) > w * 0.5) {
      segs.push([]);
    }
    segs[segs.length - 1]!.push(p);
    prev = p;
  }
  return segs.filter((s) => s.length > 1);
}
