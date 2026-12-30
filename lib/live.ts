import "server-only";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { Piece } from "./traffic";
import { pointAt } from "./nav";

// Live traffic, if you add a free key from developer.tomtom.com to .env.local (TOMTOM_KEY). Without a key, this file does nothing.
const key = process.env.TOMTOM_KEY;
export const hasLive = !!key;
type Road = { level: number; line: [number, number][] };
const store = ((globalThis as any).__live ??= new Map()) as Map<string, { at: number; roads: Promise<Road[]> }>;
const Z = 14, n = 2 ** Z;
const tileOf = (lng: number, lat: number) => { const r = (lat * Math.PI) / 180; return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n)]; };

export const flowUrl = (z: string, x: string, y: string) => `https://api.tomtom.com/traffic/map/4/tile/flow/relative/${z}/${x}/${y}.pbf?key=${key}`;
function tile(x: number, y: number) {
  const id = `${x}/${y}`, old = store.get(id);
  if (old && Date.now() - old.at < 120_000) return old.roads;
  const roads = fetch(flowUrl(String(Z), String(x), String(y)), { signal: AbortSignal.timeout(5000) }).then(async (r) => {
    if (!r.ok) throw new Error(String(r.status));
    const layer = Object.values(new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer()))).layers)[0], out: Road[] = [];
    for (let i = 0; layer && i < layer.length; i++) {
      const f = layer.feature(i), level = f.properties.road_closure ? 0.05 : Number(f.properties.traffic_level);
      if (!Number.isFinite(level)) continue;
      for (const part of f.loadGeometry()) out.push({ level, line: part.map((p) => [((x + p.x / f.extent) / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + p.y / f.extent)) / n))) * 180) / Math.PI]) });
    }
    return out;
  });
  store.set(id, { at: Date.now(), roads }); roads.catch(() => store.delete(id)); if (store.size > 400) store.delete(store.keys().next().value!);
  return roads;
}
/** Adds the live speed to every piece that runs on a road TomTom knows. */
export async function addLive(pieces: Piece[], line: [number, number][]) {
  if (!key) return false;
  let found = 0;
  await Promise.all(pieces.slice(0, 160).map(async (p) => {
    const at = pointAt(line, (p.from + p.to) / 2), [x, y] = tileOf(at.lng, at.lat), roads = await tile(x, y).catch(() => [] as Road[]), k = 111320 * Math.cos((at.lat * Math.PI) / 180);
    let best = 28, level: number | undefined;
    for (const r of roads) for (let i = 1; i < r.line.length; i++) {
      const [ax, ay] = r.line[i - 1], [bx, by] = r.line[i], dx = (bx - ax) * k, dy = (by - ay) * 110574, len = Math.hypot(dx, dy); if (!len) continue;
      const px = (at.lng - ax) * k, py = (at.lat - ay) * 110574, t = Math.max(0, Math.min(1, (px * dx + py * dy) / (len * len))), off = Math.hypot(px - dx * t, py - dy * t);
      if (off < best) { best = off; level = r.level; }
    }
    if (level != null) { p.live = level; found++; }
  }));
  return found > pieces.length * 0.2;
}
