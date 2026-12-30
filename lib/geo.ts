export type Point = { lat: number; lng: number };

// Distance between two points on the globe, in km (the "haversine" formula).
export function kmBetween(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// A circle drawn as a 64-sided shape, ready for the map.
export function circle(center: Point, km: number): [number, number][] {
  const dLat = km / 110.574, dLng = km / (111.32 * Math.cos((center.lat * Math.PI) / 180));
  return Array.from({ length: 65 }, (_, i) => {
    const t = (i / 64) * 2 * Math.PI;
    return [center.lng + dLng * Math.cos(t), center.lat + dLat * Math.sin(t)];
  });
}

// Moves a point 80 to 200 m in a random direction, so a home's exact door is not public.
export function blur(p: Point): Point {
  const t = Math.random() * 2 * Math.PI, km = 0.08 + Math.random() * 0.12;
  return { lat: p.lat + (km / 110.574) * Math.sin(t), lng: p.lng + (km / (111.32 * Math.cos((p.lat * Math.PI) / 180))) * Math.cos(t) };
}

