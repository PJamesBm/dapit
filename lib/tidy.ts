import { kmBetween, type Point } from "./geo";
import type { Group } from "./placeTypes";
import { towns } from "./site";

/* The open list has places standing in the wrong town: Kawasan Falls (Badian) next to SM City, or the airport in Mabolo.
   Usually someone typed only "Cebu", and the point landed in the middle of the city. This file finds them, so they stay off the map. */

const plain = (s: string) => ` ${s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
// Some town names are also street names or first names, so they only count in the "town" box of the address.
const vague = new Set(["carmen", "san francisco", "santa fe", "toledo", "pilar", "naga", "tudela", "poro", "san fernando", "san remigio", "alegria", "ronda", "alcantara", "compostela", "medellin", "talisay", "santander", "asturias", "borbon", "sogod"]);
const sure = towns.filter((t) => !vague.has(plain(t.name).trim())).map((t) => ({ ...t, word: plain(t.name) }));
const all = towns.map((t) => ({ ...t, word: plain(t.name) }));
// Places that cannot move to another town. A shop called "Carcar Lechon" can be anywhere, a waterfall cannot.
const fixed = new Set<Group>(["nature", "sight", "church", "school", "public", "travel", "hotel", "health"]);
const outside = / (ormoc|surigao|bohol|tagbilaran|panglao|dumaguete|bacolod|manila|leyte|tacloban|davao|iligan|cagayan|butuan|iloilo|boracay|siquijor|negros|maasin|dapitan|ozamiz|makati|quezon city|samar) /;
const mactan = / (plantation bay|costabella|shangri la|maribago|crimson resort|jpark|movenpick|be resort|solea|dusit thani mactan|tambuli|cordova reef) /;
const centre = { lat: 10.314, lng: 123.899 }, airport = { lat: 10.3075, lng: 123.979 };
// Inland Cebu City. Nobody swims, lands a plane or finds a waterfall here.
const inland = (p: Point) => kmBetween(p, centre) < 3.6 && p.lng < 123.919;

export function misplaced(r: Point & { name: string; address: string; town: string; group: Group; type: string }): boolean {
  const name = plain(r.name), address = plain(r.address), town = plain(r.town), far = (t: { lat: number; lng: number; km: number }) => kmBetween(r, t) > Math.max(11, t.km * 3);
  const own = town.trim() !== "cebu" && town.trim() !== "cebu city" ? all.find((t) => town.includes(t.word)) : undefined;
  if (own && far(own)) return true;
  if (sure.some((t) => address.includes(t.word) && far(t))) return true;
  if (fixed.has(r.group)) {
    if (sure.some((t) => name.includes(t.word) && far(t))) return true;
    if (outside.test(name) || outside.test(address) || outside.test(town)) return true;
    if (mactan.test(name) && r.lng < 123.935) return true;
    if (/ (airport) /.test(name) && kmBetween(r, airport) > 4 && r.lat < 10.6) return true;
    if (inland(r) && (/ (beach|falls|waterfalls?|island|cave|dive|diving|port of \w+|lighthouse) /.test(name) || /beach|waterfall|island|lighthouse/.test(r.type))) return true;
  }
  return false;
}

/** Schools, hospitals and the like are often listed twice, a few streets apart. The surest one stays. */
export function twins<T extends Point & { name: string; group: Group; sure: number }>(rows: T[]): Set<T> {
  const seen = new Map<string, T[]>(), out = new Set<T>();
  for (const r of rows) { // the list is sorted, the surest first
    if (!fixed.has(r.group)) continue;
    const key = plain(r.name).trim(); if (key.split(" ").length < 3) continue;
    const old = seen.get(key) ?? []; if (old.some((o) => kmBetween(o, r) < 3)) out.add(r); else seen.set(key, [...old, r]);
  }
  return out;
}
