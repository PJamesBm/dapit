import "server-only";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { one, query } from "./db";
import type { Point } from "./geo";
import type { Mode, Poi } from "./nav";
import { notesIn } from "./notes";
import { site } from "./site";

export const agent = () => ({ "User-Agent": `${site.name}/0.3 (${process.env.CONTACT_EMAIL || "no contact set"})` });

// The road computer is a free service run by volunteers (FOSSGIS). Their rule: one question per second for the whole app.
// This hands out one-second slots in the database, so it also works when many servers run at once.
export async function waitTurn(key: string) {
  for (let i = 0; i < 6; i++) {
    if (await one("insert into rate_hits (key) select $1::text where not exists (select 1 from rate_hits where key = $1::text and at > now() - interval '1 second') returning 1 as ok", [key])) return;
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 500));
  }
  throw new Error("busy");
}

/** The answer, or `other` when it fails or takes too long. */
export const soon = <T>(work: Promise<T>, other: T, ms: number) => Promise.race([work.catch(() => other), new Promise<T>((r) => setTimeout(() => r(other), ms))]);

export async function findRoute(from: Point, to: Point, mode: Mode) {
  await waitTurn("router");
  const base = process.env.ROUTER_URL ?? "https://routing.openstreetmap.de";
  const p = (x: Point) => `${x.lng.toFixed(6)},${x.lat.toFixed(6)}`;
  const res = await fetch(`${base}/routed-${mode === "motor" ? "car" : mode}/route/v1/driving/${p(from)};${p(to)}?steps=true&overview=false&geometries=geojson`, { headers: agent(), signal: AbortSignal.timeout(12_000) });
  const data = await res.json().catch(() => null);
  if (data?.code === "NoRoute" || data?.code === "NoSegment") return null;
  if (!res.ok || data?.code !== "Ok") throw new Error(`Router answered ${res.status} ${data?.code ?? ""}`);
  return data.routes[0];
}

/* Landmarks come from the same free map tiles the screen shows. Each tile is a small square of the city. */
type Store = { template?: { url: string; at: number }; tiles: Map<string, Poi[]> };
const store = ((globalThis as any).__pois ??= { tiles: new Map() }) as Store;
const Z = 14;
const tileOf = ([lng, lat]: [number, number]) => {
  const n = 2 ** Z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n)];
};
async function tile(x: number, y: number): Promise<Poi[]> {
  const key = `${x}/${y}`, known = store.tiles.get(key);
  if (known) return known;
  if (!store.template || Date.now() - store.template.at > 3600_000) {
    const j = await fetch("https://tiles.openfreemap.org/planet", { headers: agent(), signal: AbortSignal.timeout(6000) }).then((r) => r.json());
    store.template = { url: j.tiles[0], at: Date.now() };
  }
  const res = await fetch(store.template.url.replace("{z}", String(Z)).replace("{x}", String(x)).replace("{y}", String(y)), { headers: agent(), signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`Tile ${res.status}`);
  const out: Poi[] = [], buf = new Uint8Array(await res.arrayBuffer());
  const layer = buf.length ? new VectorTile(new PbfReader(buf)).layers.poi : undefined;
  for (let i = 0; layer && i < layer.length; i++) {
    const f = layer.feature(i), q = f.properties, g = f.loadGeometry()[0]?.[0];
    const name = String(q["name:en"] ?? q["name:latin"] ?? q["name_en"] ?? q.name ?? "").trim();
    if (!g || !/^[\p{Script=Latin}\d]/u.test(name)) continue; // the voice can only read our alphabet
    const n = 2 ** Z, lng = ((x + g.x / f.extent) / n) * 360 - 180, lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + g.y / f.extent)) / n))) * 180) / Math.PI;
    const type = [q.subclass, q.class].map(String);
    out.push({ name, type: type[0] === "undefined" ? type[1] : type[0], rank: Number(q.rank ?? 30), lat, lng });
  }
  if (store.tiles.size > 300) store.tiles.delete(store.tiles.keys().next().value!);
  store.tiles.set(key, out);
  return out;
}

export async function placesAlong(line: [number, number][]) {
  const want = new Map<string, [number, number]>();
  for (const p of line) { const [x, y] = tileOf(p); want.set(`${x}/${y}`, [x, y]); if (want.size >= 30) break; }
  const lats = line.map((p) => p[1]), lngs = line.map((p) => p[0]), pad = 0.001;
  const box: [number, number, number, number] = [Math.min(...lngs) - pad, Math.min(...lats) - pad, Math.max(...lngs) + pad, Math.max(...lats) + pad];
  const [tiles, ours, notes] = await Promise.all([
    // If a tile fails, the directions still work: they just mention fewer landmarks.
    // After 2.5 seconds it goes on with the ones that did arrive.
    Promise.all([...want.values()].map(([x, y]) => soon(tile(x, y), [] as Poi[], 2500))),
    // Restaurants people added to Dapit can be landmarks too. Made-up samples cannot: they are not really there.
    query<{ title: string; kind: string; lat: number; lng: number }>("select title, kind, pub_lat as lat, pub_lng as lng from listings where kind in ('eat','spot') and status = 'active' and source <> 'sample' and not approx and pub_lat between $1::float8 and $2::float8 and pub_lng between $3::float8 and $4::float8 limit 400", [box[1], box[3], box[0], box[2]]),
    notesIn(box),
  ]);
  const pois = tiles.flat(), have = new Set(pois.map((p) => p.name.toLowerCase()));
  for (const o of ours) if (!have.has(o.title.toLowerCase())) pois.push({ name: o.title, type: o.kind === "spot" ? "attraction" : "restaurant", rank: 20, lat: o.lat, lng: o.lng, ours: true });
  return { pois, warnings: notes.filter((n) => n.yes > 0) }; // only notes that someone confirmed
}
