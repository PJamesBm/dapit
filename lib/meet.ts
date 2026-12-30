import "server-only";
import { randomBytes } from "node:crypto";
import { browse } from "./atlas";
import { one, query } from "./db";
import { kmBetween, type Point } from "./geo";
import { agent, waitTurn } from "./route";
import { everywhere } from "./site";
import { cebuTime, drive, zoneOf, type Mode, type Piece } from "./traffic";
import { hoursOf, wants, type Going, type Meet, type MeetPlace, type Want } from "./meetTypes";

/* TAGBO: a fair place in the middle.
   1. Find the point where the friend who travels longest has the shortest trip.
   2. Take the places of the right kind around that point.
   3. Ask the free road service for everyone's travel time to the best 24 of them, and add the traffic of that hour.
   4. Give a place points for a short longest trip (that is what makes it fair) and for a short trip on average. */

type Start = Point & { going: Going };
const asMode = (g: Going): Mode => (g === "jeep" ? "car" : g);
// When does the trip happen? Now, or the next time it is that hour in Cebu.
export function dayOf(hour: number | null, now = Date.now()) { if (hour == null) return now; const at = cebuTime(now).hour; return now + (((hour - at + 24) % 24) || 24) * 3600_000; }

function minutes(from: Start, to: Point, meters: number, free: number, at: number) {
  const mode = asMode(from.going), n = 4;
  const pieces: Piece[] = Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return { from: (meters * i) / n, to: (meters * (i + 1)) / n, free: free / n, busy: 1, zone: zoneOf({ lat: from.lat + (to.lat - from.lat) * t, lng: from.lng + (to.lng - from.lng) * t }) }; });
  if (from.going === "foot") return meters / 1.3 / 60;
  const s = drive(pieces, at, mode).seconds / 60;
  return from.going === "jeep" ? s * 1.35 + 8 : s; // stops on the way, and waiting for one to pass
}
const guess = (from: Start, to: Point, at: number) => { const m = kmBetween(from, to) * 1350; return minutes(from, to, m, m / 9.5, at); };
const fair = (all: number[]) => Math.max(...all) * 0.65 + (all.reduce((n, x) => n + x, 0) / all.length) * 0.35;

export async function findMiddle(people: Start[], want: Want, hour: number | null): Promise<MeetPlace[]> {
  const at = dayOf(hour), w = wants[want];
  // 1. Try a grid of points between everyone, and keep the fairest.
  const box = [Math.min(...people.map((p) => p.lng)), Math.min(...people.map((p) => p.lat)), Math.max(...people.map((p) => p.lng)), Math.max(...people.map((p) => p.lat))];
  let mid = { lat: box[1], lng: box[0] }, best = Infinity;
  for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) { const p = { lng: box[0] + ((box[2] - box[0]) * i) / 14, lat: box[1] + ((box[3] - box[1]) * j) / 14 }, s = fair(people.map((x) => guess(x, p, at))); if (s < best) { best = s; mid = p; } }
  // 2. Places around it. Only one for every few streets, so you get real choices.
  const seen = new Set<string>(), names = new Set<string>(), picks = browse({ near: mid, types: w.types, limit: 420 }).rows
    .map((s) => ({ s, score: fair(people.map((p) => guess(p, s, at))) - (s.phone ? 1 : 0) - (s.web ? 1 : 0) - (w.known?.test(s.name) ? 5 : 0) })).sort((a, b) => a.score - b.score)
    .filter(({ s }) => { const c = `${Math.round(s.lat / 0.004)}:${Math.round(s.lng / 0.004)}`, n = s.name.toLowerCase().split(/[-(,]/)[0].trim(); if (seen.has(c) || names.has(n)) return false; seen.add(c); names.add(n); return true; }).slice(0, 24).map((x) => x.s);
  if (!picks.length) return [];
  // 3. Real roads instead of straight lines. If the service is busy, the guess is still good enough to choose.
  const table = new Map<number, { free: number; meters: number }[]>();
  for (const foot of [false, true]) {
    const who = people.map((p, i) => ({ p, i })).filter(({ p }) => (p.going === "foot") === foot); if (!who.length) continue;
    try {
      await waitTurn("router");
      const list = [...who.map((x) => x.p), ...picks].map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(";"), range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i).join(";");
      const r = await fetch(`${process.env.ROUTER_URL ?? "https://routing.openstreetmap.de"}/routed-${foot ? "foot" : "car"}/table/v1/driving/${list}?annotations=duration,distance&sources=${range(0, who.length)}&destinations=${range(who.length, picks.length)}`, { headers: agent(), signal: AbortSignal.timeout(9000) });
      const d = await r.json(); if (d.code !== "Ok") throw new Error(d.code);
      who.forEach(({ i }, k) => table.set(i, picks.map((_, n) => ({ free: d.durations[k][n], meters: d.distances?.[k]?.[n] ?? d.durations[k][n] * 9 }))));
    } catch (e) { console.error("Tagbo uses its own guess for the roads:", (e as Error).message); }
  }
  // 4. Points.
  return picks.map((s, n) => {
    const each = people.map((p, i) => { const t = table.get(i)?.[n]; return t && t.free != null ? minutes(p, s, t.meters, t.free, at) : guess(p, s, at); });
    return { ...s, minutes: each.map((x) => Math.max(1, Math.round(x))), score: fair(each) - (s.phone || s.web ? 1 : 0) - (w.known?.test(s.name) ? 4 : 0) };
  }).sort((a, b) => a.score - b.score).slice(0, 5).map(({ score: _s, ...x }) => x);
}

/* A shared Tagbo. Friends open the link and add where they start, without an account. It is thrown away after three days. */
export const newSecret = () => randomBytes(18).toString("base64url");
const letters = "abcdefghjkmnpqrstuvwxyz23456789";
const newCode = () => [...randomBytes(7)].map((b) => letters[b % letters.length]).join("");
type Person = { id: string; name: string; place: string; lat: number; lng: number; mode: Going; secret: string; vote: string | null };
const cache = ((globalThis as any).__meets ??= new Map()) as Map<string, { key: string; at: number; places: MeetPlace[] }>;

export async function createMeet(want: Want, hour: number | null) {
  await query("delete from meets where created_at < now() - interval '3 days'");
  const code = newCode(); await query("insert into meets (code, want, hour) values ($1,$2,$3)", [code, want, hour]); return code;
}
export const changeMeet = (code: string, want: Want, hour: number | null) => query("update meets set want = $2, hour = $3 where code = $1", [code, want, hour]);
export async function addPerson(code: string, p: { name: string; place: string; lat: number; lng: number; going: Going }, secret: string) {
  const n = await one<{ n: number }>("select count(*)::int as n from meet_people where meet_code = $1", [code]); if ((n?.n ?? 0) >= 8) throw new Error("This Tagbo is full. Eight people is the most.");
  await query("insert into meet_people (meet_code, name, place, lat, lng, mode, secret) values ($1,$2,$3,$4,$5,$6,$7)", [code, p.name, p.place, p.lat, p.lng, p.going, secret]);
}
export const removePerson = (code: string, id: string, secret: string) => query("delete from meet_people where meet_code = $1 and id = $2 and secret = $3", [code, id, secret]);
export const vote = (code: string, secret: string, place: string | null) => query("update meet_people set vote = $3 where id = (select id from meet_people where meet_code = $1 and secret = $2 order by created_at limit 1)", [code, secret, place]);

export async function readMeet(code: string, secret: string): Promise<Meet | null> {
  const m = await one<{ code: string; want: Want; hour: number | null }>("select code, want, hour from meets where code = $1 and created_at > now() - interval '3 days'", [code]); if (!m) return null;
  const people = await query<Person>("select id, name, place, lat, lng, mode, secret, vote from meet_people where meet_code = $1 order by created_at", [code]);
  // The hard part runs again only when somebody joined, left, or changed the plan, or the traffic is 20 minutes older.
  const key = JSON.stringify([m.want, m.hour, people.map((p) => [p.lat, p.lng, p.mode])]), old = cache.get(code); let places = old?.places ?? [];
  if (!old || old.key !== key || Date.now() - old.at > 20 * 60_000) { places = people.length > 1 ? await findMiddle(people.map((p) => ({ lat: p.lat, lng: p.lng, going: p.mode })), m.want, m.hour) : []; cache.set(code, { key, at: Date.now(), places }); if (cache.size > 300) cache.delete(cache.keys().next().value!); }
  // Friends see each other's area, not the exact house. Only you see your own starting point.
  const area = (p: Point) => everywhere.reduce((a, b) => (kmBetween(a, p) < kmBetween(b, p) ? a : b)).name;
  const firsts = new Set<string>(), voters = people.filter((p) => !firsts.has(p.secret) && firsts.add(p.secret));
  return { code, want: m.want, hour: m.hour, places: places.map((p) => ({ ...p, votes: voters.filter((v) => v.vote === p.id).map((v) => v.name) })), voted: voters.find((v) => v.secret === secret)?.vote ?? null,
    people: people.map((p) => { const mine = !!secret && p.secret === secret; return { id: p.id, name: p.name, going: p.mode, mine, place: mine ? p.place : `Near ${area(p)}`, lat: mine ? p.lat : Math.round(p.lat * 100) / 100, lng: mine ? p.lng : Math.round(p.lng * 100) / 100 }; }) };
}
export const cleanHour = (h: any): number | null => (typeof h === "number" && hoursOf.some((x) => x.hour === h) ? h : null);
