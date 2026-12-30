import { kmBetween, type Point } from "./geo";

/* HOW LONG IT REALLY TAKES.
   The free route service answers as if every road were empty. These numbers bring it back to earth.
   They start from what was measured here: 25 to 33 km/h on N. Bacalso Avenue in Naga (TSSP, 2019), and 4 to 21 km/h on
   the main roads of Cebu City (feasibility study of the Cebu BRT). They are a good guess for a usual day, not live.
   With a free TomTom key in .env.local, lib/live.ts adds what is happening right now. */

export type Zone = "city" | "metro" | "island";
export type Level = 0 | 1 | 2; // clear, slow, heavy
export type Piece = { from: number; to: number; free: number; zone: Zone; busy: number; live?: number; report?: number };
export type Mode = "car" | "motor" | "bike" | "foot";

const cores = [{ lat: 10.311, lng: 123.9, km: 6 }, { lat: 10.335, lng: 123.944, km: 4 }, { lat: 10.311, lng: 123.955, km: 4 }];
export const zoneOf = (p: Point): Zone => (cores.some((c) => kmBetween(c, p) < c.km) ? "city" : kmBetween(cores[0], p) < 19 && p.lat > 10.2 && p.lng > 123.72 ? "metro" : "island");
// Kilometers an hour: at night with empty roads, and at the worst hour.
const speeds: Record<Zone, [number, number]> = { city: [31, 12], metro: [40, 20], island: [50, 33] };

// How busy each hour is, from 0 (empty) to 1 (worst). Monday to Friday, Saturday, Sunday and holidays.
const week = [0, 0, 0, 0, 0.05, 0.3, 0.72, 1, 0.92, 0.66, 0.58, 0.64, 0.66, 0.6, 0.6, 0.7, 0.88, 1, 1, 0.76, 0.48, 0.28, 0.12, 0.04];
const saturday = [0, 0, 0, 0, 0.05, 0.18, 0.38, 0.5, 0.56, 0.62, 0.7, 0.78, 0.76, 0.72, 0.72, 0.76, 0.84, 0.88, 0.84, 0.7, 0.5, 0.32, 0.16, 0.06];
const sunday = [0, 0, 0, 0, 0.05, 0.14, 0.26, 0.34, 0.42, 0.48, 0.54, 0.58, 0.56, 0.52, 0.52, 0.56, 0.62, 0.66, 0.62, 0.5, 0.34, 0.2, 0.1, 0.04];
/** The time in Cebu, whatever clock the server has. */
export function cebuTime(t: number) { const d = new Date(t + 8 * 3600_000); return { hour: d.getUTCHours() + d.getUTCMinutes() / 60, day: d.getUTCDay() }; }
export function busyness(t: number) {
  const { hour, day } = cebuTime(t), list = day === 0 ? sunday : day === 6 ? saturday : week, h = Math.floor(hour);
  return list[h] + (list[(h + 1) % 24] - list[h]) * (hour - h);
}
// Roads everyone here knows as slow. Bigger is slower. Change them when the city changes.
export const busyRoads: [string, number][] = [["Natalio B. Bacalso|Natalio Bacalso|N. Bacalso|Bacalso", 1.3], ["M.J. Cuenco|Mariano Jesus Cuenco", 1.3], ["Gov. M. Cuenco|Governor M. Cuenco|Governor Cuenco|Governor Mariano Cuenco", 1.35], ["A.S. Fortuna|A. S. Fortuna", 1.35], ["Ouano", 1.25], ["U.N. Avenue|United Nations", 1.3], ["Escario", 1.25], ["Osmeña Boulevard|Osmena Boulevard", 1.2], ["Colon", 1.35], ["Salinas", 1.2], ["Gorordo", 1.15], ["Archbishop Reyes", 1.2], ["Juan Luna", 1.25], ["Lopez Jaena", 1.25], ["General Maxilom|Mango Avenue", 1.2], ["Cebu North|Plaridel", 1.2], ["Tres de Abril", 1.25], ["Rama", 1.2]];
const busyList = busyRoads.map(([names, x]) => [new RegExp(names.replace(/\./g, "\\.?").replace(/ /g, "\\s*"), "i"), x] as const);
export const busyOf = (road: string) => busyList.find(([r]) => r.test(road))?.[1] ?? 1;

/** Splits a route into pieces of about 500 meters, each with its place, its road, and its time on an empty road. */
export function piecesOf(steps: { distance: number; duration: number; name: string; geometry: { coordinates: [number, number][] } }[]): Piece[] {
  const out: Piece[] = []; let gone = 0;
  for (const s of steps) {
    if (s.distance < 1) continue;
    const n = Math.max(1, Math.round(s.distance / 500)), c = s.geometry.coordinates;
    for (let i = 0; i < n; i++) { const [lng, lat] = c[Math.min(c.length - 1, Math.floor(((i + 0.5) / n) * c.length))]; out.push({ from: gone + (s.distance * i) / n, to: gone + (s.distance * (i + 1)) / n, free: s.duration / n, zone: zoneOf({ lat, lng }), busy: busyOf(s.name) }); }
    gone += s.distance;
  }
  return out;
}
const dip: Record<Mode, number> = { car: 1, motor: 0.45, bike: 0.25, foot: 0 }; // how much a jam slows you down: motorcycles pass between the cars

/** Drives the whole route in the head, piece by piece, with the clock running. */
export function drive(pieces: Piece[], start: number, mode: Mode, rain = false) {
  let t = start; const levels: { from: number; to: number; level: Level }[] = [];
  for (const p of pieces) {
    const [night, worst] = speeds[p.zone], b = Math.min(1.25, busyness(t) * p.busy), km = (p.to - p.from) / 1000;
    let usual = Math.max(worst / 1.25, night - (night - worst) * b);
    if (p.live != null) usual = Math.max(3, night * p.live); // what is happening now beats what is usual
    if (p.report != null) usual = Math.min(usual, Math.max(4, night * p.report));
    const slow = Math.max(p.free * 1.12, (km / usual) * 3600), empty = Math.max(p.free * 1.12, (km / night) * 3600);
    const seconds = mode === "foot" || mode === "bike" ? p.free * (1 + (dip[mode] * b) / 4) : empty + (slow - empty) * dip[mode];
    const ratio = usual / night, level: Level = ratio < 0.46 ? 2 : ratio < 0.68 ? 1 : 0, last = levels.at(-1);
    if (last && last.level === level) last.to = p.to; else levels.push({ from: p.from, to: p.to, level });
    t += seconds * (rain && mode !== "foot" ? 1.12 : 1) * 1000;
  }
  return { seconds: (t - start) / 1000, levels };
}
/** The same trip, leaving now and at every half hour after. */
export function departures(pieces: Piece[], now: number, mode: Mode, rainAt: (t: number) => boolean) {
  const first = Math.ceil(now / 1800_000) * 1800_000, later = pieces.map((p) => ({ ...p, live: undefined, report: undefined }));
  return [{ at: now, seconds: drive(pieces, now, mode, rainAt(now)).seconds }, ...Array.from({ length: 24 }, (_, i) => { const at = first + i * 1800_000; return { at, seconds: drive(at - now < 1500_000 ? pieces : later, at, mode, rainAt(at)).seconds }; })];
}
export const words = (b: number) => (b > 0.85 ? "Rush hour" : b > 0.62 ? "Busy roads" : b > 0.35 ? "Some traffic" : "Clear roads");
