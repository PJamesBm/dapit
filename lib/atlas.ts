import "server-only";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { query } from "./db";
import type { Point } from "./geo";
import { foodTypes, groupOf, groups, typeLabel, wanted, type Group } from "./placeTypes";
import { misplaced, twins } from "./tidy";
import type { Spot } from "./types";

/* THE ATLAS: every place in Cebu, from data/cebu-places.json.gz (made by scripts/places.mjs).
   About 60,000 places fit in memory, and looking through all of them takes a few hundredths of a second,
   so this needs no database and no paid search service. */

type Row = { id: string; name: string; type: string; group: Group; lat: number; lng: number; sure: number; address: string; town: string; phone: string; web: string; n: string; a: string; t: string };
type Atlas = { rows: Row[]; byId: Map<string, Row>; words: Map<string, number>; grid: Map<string, Row[]>; release: string; stamp: number };
const store = ((globalThis as any).__atlas ??= {}) as { atlas?: Atlas; started?: number; checked?: number; gone?: Set<string>; goneAt?: number };

const file = () => path.join(/* turbopackIgnore: true */ process.cwd(), "data", "cebu-places.json.gz");
const progress = () => path.join(/* turbopackIgnore: true */ process.cwd(), "data", "progress.json");
const flat = (s: string) => (/^[\x00-\x7f]*$/.test(s) ? s : s.normalize("NFD").replace(/[\u0300-\u036f]/g, "")); // most names have no accents, and then this is quick
export const plain = (s: string) => flat(s).toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const cell = (lng: number, lat: number) => `${Math.floor(lng * 100)}:${Math.floor(lat * 100)}`; // squares of about 1 km

// Reading the list takes a moment. It is cut in small pieces ("yield" is a pause), so the server can answer other people in between.
function* build(stamp: number): Generator<void, Atlas> {
  const d = JSON.parse(gunzipSync(readFileSync(file())).toString()) as { release: string; kinds: string[]; towns: string[]; places: any[][] };
  yield;
  const kinds = d.kinds.map((k) => { const [basic, type] = k.split("|"); return { type: type || basic, group: groupOf(`${type}`) === "office" ? groupOf(basic) : groupOf(type), t: ` ${plain(typeLabel(type || basic))} ${basic.replace(/_/g, " ")} ` }; });
  const every: Row[] = [], rows: Row[] = [], words = new Map<string, number>(), grid = new Map<string, Row[]>(), step = 1500;
  for (const [i, [id, name, k, x, y, sure, address, town, phone, web]] of d.places.entries()) {
    every.push({ id, name, ...kinds[k], lng: x / 1e5, lat: y / 1e5, sure: sure / 100, address, town: d.towns[town], phone, web, n: ` ${plain(name)} `, a: ` ${plain(`${address} ${d.towns[town]}`)} ` });
    if (i % step === 0) yield;
  }
  const again = twins(every);
  for (const [i, r] of every.entries()) {
    if (i % step === 0) yield;
    if (again.has(r) || misplaced(r)) continue;
    rows.push(r);
    for (const w of new Set((r.n + r.a).split(" "))) if (w) words.set(w, (words.get(w) ?? 0) + 1);
    const c = cell(r.lng, r.lat); (grid.get(c) ?? grid.set(c, []).get(c)!).push(r);
  }
  return { rows, byId: new Map(rows.map((r) => [r.id, r])), words, grid, release: d.release, stamp };
}
let work: Generator<void, Atlas> | null = null;
/** One piece of the work. True when there is nothing left to do. */
function piece(): boolean {
  if (!work) return true;
  try {
    const r = work.next();
    if (!r.done) return false;
    store.atlas = r.value;
  } catch (e) { console.error("The list of places could not be read:", (e as Error).message); }
  work = null;
  return true;
}
function begin(): boolean {
  store.checked = Date.now();
  if (!existsSync(file())) return false;
  const stamp = statSync(file()).mtimeMs;
  if (store.atlas?.stamp === stamp) return false;
  work ??= build(stamp);
  return true;
}
function read(): Atlas | null {
  if (store.atlas && Date.now() - (store.checked ?? 0) < 5000) return store.atlas;
  if (work || begin()) while (!piece()); // somebody needs the list now: finish it in one go
  return store.atlas ?? null;
}

/** Reads the list before anybody asks for it (instrumentation.ts), piece by piece. */
export async function warmUp() {
  if (!store.atlas && !work) begin();
  while (!piece()) await new Promise((r) => setTimeout(r, 1));
}

// On your own computer, Dapit downloads the places by itself the first time. Online it never does: there, the file comes with the code.
export function atlasState(): { ready: boolean; count: number; done?: number; text?: string; error?: string; release?: string } {
  const a = read();
  if (a) return { ready: true, count: a.rows.length, release: a.release };
  let note: any = null;
  try { note = JSON.parse(readFileSync(progress(), "utf8")); } catch {}
  const alive = note && !note.error && Date.now() - note.at < 90_000;
  const canStart = !process.env.VERCEL && process.env.PLACES !== "off";
  if (canStart && !alive && Date.now() - (store.started ?? 0) > 10 * 60_000) {
    store.started = Date.now();
    const script = path.join(/* turbopackIgnore: true */ process.cwd(), "scripts", "places.mjs");
    spawn(process.execPath, [script, "--quiet"], { stdio: "ignore", windowsHide: true, env: { ...process.env, NODE_OPTIONS: "" } }).on("error", () => {});
    return { ready: false, count: 0, done: 0, text: "Getting every place in Cebu" };
  }
  return { ready: false, count: 0, done: alive ? note.done : undefined, text: alive ? note.text : undefined, error: note?.error };
}

// Places your team removed after a report stay away, even though the big list still has them.
export async function syncGone() {
  if (store.gone && Date.now() - store.goneAt! < 60_000) return;
  store.goneAt = Date.now(); store.gone ??= new Set();
  store.gone = new Set((await query<{ ref: string }>("select source_ref as ref from listings where source = 'atlas' and status = 'removed'")).map((r) => r.ref.slice(6)));
}
const here = (r: Row) => !store.gone?.has(r.id);

export const toSpot = (r: Row): Spot => ({ id: r.id, name: r.name, type: typeLabel(r.type), group: r.group, lat: r.lat, lng: r.lng, address: r.address, town: r.town, phone: r.phone, web: r.web });
export const spotById = (id: string) => { const r = read()?.byId.get(id); return r ? { ...toSpot(r), kind: groups[r.group].kind } : null; };

const km = (r: Row, p: Point) => Math.hypot((r.lng - p.lng) * 109.6, (r.lat - p.lat) * 110.6);
const skip = new Set("a an the of in at on and or near nearby around by to for sa ng nga ang og ug duol ni si my me from with".split(" "));

// One letter wrong is fine: "jolibee" still finds Jollibee.
function distance(a: string, b: string, most: number) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) { row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, row[j]); }
    if (low > most) return most + 1;
    last = row;
  }
  return last[b.length];
}
function closest(word: string, words: Map<string, number>) {
  if (word.length < 4 || /\d/.test(word)) return null;
  const most = word.length < 7 ? 1 : 2; let best: string | null = null, score = -1;
  for (const [w, n] of words) { if (w[0] !== word[0] || n < 2) continue; const d = distance(word, w, most); if (d <= most) { const s = n / 10 ** (d * 2); if (s > score) { score = s; best = w; } } }
  return best;
}

export type Look = { near?: Point | null; view?: [number, number, number, number] | null; limit?: number; inside?: (p: Point) => boolean; groups?: Group[]; types?: RegExp };
const allowed = (r: Row, o: Look) => here(r) && (!o.groups || o.groups.includes(r.group)) && (!o.types || o.types.test(r.type)) && (!o.inside || o.inside(r));
const top = (list: { r: Row; s: number }[], n: number) => list.sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.r);

export const isType = (text: string) => wanted.some(([r]) => r.test(plain(text)));

/* Search by name. Each word you type counts for more when it is rare: in "Bayfront Hotel North Reclamation",
   "bayfront" says much more than "hotel", so the Bayfront wins even if one word does not match. */
export function findPlaces(text: string, o: Look = {}): { rows: Spot[]; total: number; about?: string } {
  const a = read(), q = plain(text);
  if (!a || !q) return { rows: [], total: 0 };
  // "Botika" or "gas station" asks for a kind of place, so the nearest ones come first.
  const kind = wanted.find(([r]) => r.test(q));
  if (kind) return { ...browse({ ...o, types: kind[1] }), about: kind[2] };
  let tokens = q.split(" ").filter((t) => !skip.has(t)); if (!tokens.length) tokens = q.split(" ");
  tokens = [...new Set(tokens)].slice(0, 8);
  const N = a.rows.length, asked = tokens.map((t, i) => {
    let word = t, trust = 1, df = a.words.get(t) ?? 0;
    if (!df) {
      let begins = 0; for (const [w, n] of a.words) if (w.startsWith(t)) begins += n;
      if (begins) df = begins; else { const c = closest(t, a.words); if (c) { word = c; trust = 0.85; df = a.words.get(c)!; } }
    }
    return { word, one: word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word, trust, weight: Math.log(1 + N / (1 + df)), last: i === tokens.length - 1 };
  });
  const whole = asked.reduce((n, t) => n + t.weight, 0), hits: { r: Row; s: number }[] = [], start = ` ${asked.map((t) => t.word).join(" ")}`;
  for (const r of a.rows) {
    let got = 0, named = 0;
    for (const t of asked) {
      let s = 0;
      if (r.n.includes(` ${t.word} `)) s = 1; else if (r.n.includes(` ${t.one}`)) s = t.last || t.word.length > 3 ? 0.88 : 0.4; else if (t.word.length > 4 && r.n.includes(t.word)) s = 0.6;
      if (s) named += t.word.length;
      else if (r.t.includes(` ${t.one}`)) s = 0.7; else if (r.a.includes(` ${t.word}`)) s = 0.5;
      got += s * t.weight * t.trust;
    }
    const cover = got / whole;
    if (cover < 0.42 || !named || !allowed(r, o)) continue;
    const near = o.near ? 0.16 * Math.exp(-km(r, o.near) / 7) : 0;
    hits.push({ r, s: cover + near + r.sure * 0.12 + groups[r.group].weight / 400 + Math.min(1, named / (r.n.length - 2)) * 0.12 + (r.n.startsWith(start) ? 0.12 : 0) });
  }
  return { rows: top(hits, o.limit ?? 40).map(toSpot), total: hits.length };
}

// Everything of a kind, the nearest first, with a small push for places that are surely there.
export function browse(o: Look): { rows: Spot[]; total: number } {
  const a = read(); if (!a) return { rows: [], total: 0 };
  // No area was asked for? Then look at the part of the map on the screen, and spread the picks over it, so they do not pile up in the middle.
  if (o.view && !o.inside) {
    const [w, s, e, n] = o.view, squares = new Map<string, { r: Row; s: number }[]>(); let total = 0;
    for (const r of a.rows) {
      if (r.lng < w || r.lng > e || r.lat < s || r.lat > n || !allowed(r, o)) continue;
      const at = `${Math.floor(((r.lng - w) / (e - w)) * 8)}:${Math.floor(((r.lat - s) / (n - s)) * 6)}`; total++;
      (squares.get(at) ?? squares.set(at, []).get(at)!).push({ r, s: r.sure + (r.phone ? 0.15 : 0) + (r.web ? 0.1 : 0) });
    }
    if (total > 4) {
      for (const list of squares.values()) list.sort((x, y) => y.s - x.s);
      const rows: Row[] = [], most = o.limit ?? 40;
      for (let turn = 0; rows.length < Math.min(most, total); turn++) for (const list of squares.values()) if (list[turn] && rows.length < most) rows.push(list[turn].r);
      return { total, rows: rows.map(toSpot) };
    }
  }
  const hits = a.rows.filter((r) => allowed(r, o)).map((r) => ({ r, s: (o.near ? -km(r, o.near) : 0) + r.sure * 0.5 + (r.phone ? 0.1 : 0) }));
  return { total: hits.length, rows: top(hits, o.limit ?? 40).map(toSpot) };
}
export const foodLike = (cuisines: string[]) => { const r = cuisines.map((c) => foodTypes[c]?.source).filter(Boolean); return r.length ? new RegExp(r.join("|")) : undefined; };

// How well known is it? The list does not say, so this looks for words that big places have in their names.
const major = /\b(sm city|sm seaside|ayala|gaisano|robinsons|parkmall|city mall|j mall|university|universidad|medical center|hospital|doctors|airport|terminal|port|pier|cathedral|basilica|shrine|church|capitol|city hall|museum|falls|beach|resort|national high school|public market|carbon|plaza|sports|stadium|coliseum)\b/;
const fame = (r: Row) => groups[r.group].weight * (0.4 + r.sure) + (major.test(r.n) ? 16 : 0) + (r.phone ? 3 : 0) + (r.web ? 3 : 0) - (r.name.length > 34 ? 6 : 0);
// What to draw on the part of the map you see. Zoomed out: only what stands out. Zoomed in: nearly everything.
export function placesInBox([w, s, e, n]: [number, number, number, number], zoom: number) {
  const a = read(); if (!a || e - w > 0.6 || n - s > 0.6) return [];
  const most = zoom < 13 ? 46 : zoom < 14 ? 80 : zoom < 15 ? 160 : zoom < 16 ? 320 : 700, found = new Map<Group, { r: Row; s: number }[]>();
  for (let x = Math.floor(w * 100); x <= Math.floor(e * 100); x++) for (let y = Math.floor(s * 100); y <= Math.floor(n * 100); y++)
    for (const r of a.grid.get(`${x}:${y}`) ?? []) {
      if (r.lng < w || r.lng > e || r.lat < s || r.lat > n || !here(r)) continue;
      // From far away, a place must be certain and stand out. Up close, everything may show.
      if (zoom < 16 && r.sure < 0.6 || zoom < 14 && (r.sure < 0.85 || !major.test(r.n) && !/^(food|cafe|hotel|nature|sight)$/.test(r.group))) continue;
      (found.get(r.group) ?? found.set(r.group, []).get(r.group)!).push({ r, s: fame(r) });
    }
  // Take turns between the groups, so the map shows a mix and not forty malls.
  const lists = [...found.values()].map((l) => l.sort((p, q) => q.s - p.s)).sort((p, q) => q[0].s - p[0].s), out: Row[] = [];
  for (let turn = 0; out.length < most && lists.some((l) => l[turn]); turn++) for (const l of lists) if (l[turn] && out.length < most) out.push(l[turn].r);
  return out.map((r, i) => [r.id, r.name, r.group, r.lng, r.lat, i] as const);
}
// The places beside a road, for questions like "is there a Jollibee here?" (lib/ask.ts)
export function placesBeside(line: [number, number][]) {
  const a = read(); if (!a) return [];
  const cells = new Set<string>(), out: { name: string; type: string; rank: number; lat: number; lng: number }[] = [];
  for (const [lng, lat] of line) for (const dx of [-0.0015, 0.0015]) for (const dy of [-0.0015, 0.0015]) cells.add(cell(lng + dx, lat + dy));
  for (const c of cells) for (const r of a.grid.get(c) ?? []) if (r.sure >= 0.6 && here(r)) out.push({ name: r.name, type: r.type, rank: 30, lat: r.lat, lng: r.lng });
  return out;
}
// The nearest well-known thing, to describe a spot someone pressed: "Near SM City Cebu".
export function nearestTo(p: Point) {
  const a = read(); if (!a) return null;
  let best: Row | null = null, far = Infinity;
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (const r of a.grid.get(cell(p.lng + x / 100, p.lat + y / 100)) ?? []) { if (r.sure < 0.75) continue; const d = km(r, p) - groups[r.group].weight / 150; if (d < far) { far = d; best = r; } }
  return best ? { name: best.name, town: best.town, address: best.address } : null;
}
