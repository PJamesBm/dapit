import { kmBetween, type Point } from "./geo";
import type { Level, Mode } from "./traffic";

// The brain of the talking directions. No internet and no database in here:
// a road route and a list of nearby places go in, and the sentences Dapi will say come out.

export type { Mode };
export type Lang = "en" | "bis";
export type Poi = { name: string; type: string; rank: number; lat: number; lng: number; ours?: boolean };
type Step = { distance: number; duration: number; name: string; geometry: { coordinates: [number, number][] }; maneuver: { type: string; modifier?: string; exit?: number; bearing_before: number; bearing_after: number; location: [number, number] } };
export type Landmark = { name: string; type: string; lat: number; lng: number; where: "at" | "after" | "before"; side: "left" | "right" };
export type Turn = { at: number; turn: string; exit?: number; onto: string; landmark: Landmark | null; lat: number; lng: number; short: string };
export type Cue = { at: number; say: string; turn: number; kind: "start" | "ready" | "now" | "straight" | "warn" | "near" | "end"; sig?: string };
export type Trip = { mode: Mode; meters: number; seconds: number; line: [number, number][]; turns: Turn[]; cues: Cue[]; arriveSide: "left" | "right" | null; levels: { from: number; to: number; level: Level }[]; road: RoadNote[]; leave: { at: number; seconds: number }[]; empty: number; live: boolean; rain: boolean };
export type RoadNote = { id: string; kind: string; at: number; lat: number; lng: number; yes: number; minutes: number };

const m = (a: Point, b: Point) => kmBetween(a, b) * 1000;
const at = ([lng, lat]: [number, number]): Point => ({ lat, lng });

/* ---------- 1. Which landmark would a local point at? ---------- */

// Places almost everyone in Cebu recognizes from the road.
const famous = /^(jollibee|mc ?donald|mcdo|kfc|chowking|mang inasal|greenwich|starbucks|bo'?s coffee|dunkin|goldilocks|red ribbon|max'?s|shakey|yellow cab|7.?eleven|ministop|uncle john|mercury drug|watsons|rose pharmacy|gaisano|sm |ayala|robinsons|metro super|savemore|puregold|shell|petron|caltex|bdo|bpi|metrobank|landbank|cebuana|m ?lhuillier|palawan)/i;
const known: Record<string, number> = {
  fuel: 34, mall: 34, supermarket: 26, fast_food: 24, place_of_worship: 30, church: 30, convenience: 20, university: 30, college: 28, school: 24, hospital: 30, clinic: 12,
  bank: 18, pharmacy: 18, cafe: 14, restaurant: 13, bakery: 15, hotel: 20, lodging: 16, town_hall: 26, police: 24, fire_station: 26, cinema: 22, stadium: 28, park: 22, department_store: 24, bus_station: 24, library: 18, post: 16, bar: 8, shop: 6, grocery: 20,
};
const useless = /^(atm|parking|bicycle_parking|motorcycle_parking|toilets|bench|bus_stop|waste|recycling|drinking_water|vending|telephone|office|dentist|hairdresser|beauty|gate|entrance|bollard|information)/;

function landmarkFor(turnAt: Point, bearing: number, pois: Poi[], reach: number): Landmark | null {
  let best: { score: number; mark: Landmark } | null = null;
  const rad = (bearing * Math.PI) / 180, fx = Math.sin(rad), fy = Math.cos(rad);
  for (const p of pois) {
    if (useless.test(p.type) || p.name.length > 32) continue;
    const d = m(turnAt, p);
    if (d > reach) continue;
    // Split the distance in two: how far along our road (+ is past the turn), and how far to the side (+ is right).
    const x = (p.lng - turnAt.lng) * 111320 * Math.cos((turnAt.lat * Math.PI) / 180), y = (p.lat - turnAt.lat) * 110574;
    const along = x * fx + y * fy, side = x * fy - y * fx;
    if (Math.abs(side) > reach * 0.8) continue;
    const score = (famous.test(p.name) ? 45 : 0) + (known[p.type] ?? 4) + Math.max(0, 8 - p.rank / 5) + (p.ours ? 6 : 0) - d * 0.55 - (along > 15 ? 6 : 0);
    if (score > (best?.score ?? 6)) best = { score, mark: { name: p.name, type: p.type, lat: p.lat, lng: p.lng, side: side >= 0 ? "right" : "left", where: along < -14 ? "after" : along > 16 ? "before" : "at" } };
  }
  return best?.mark ?? null;
}

/* ---------- 2. Clean up what the road computer gives us ---------- */

const quiet = new Set(["new name", "notification", "depart", "arrive"]); // the road only changes its name: nothing to do
const isStraight = (s: Step) => !s.maneuver.modifier || s.maneuver.modifier === "straight";
const isRound = (t: string) => /roundabout|rotary/.test(t) && !/exit/.test(t);

export function buildTrip(route: { distance: number; duration: number; legs: { steps: Step[] }[] }, mode: Mode, pois: Poi[], warnings: { lat: number; lng: number; kind: string }[], to: Point & { name: string }, lang: Lang, startName = ""): Trip {
  const steps = route.legs.flatMap((l) => l.steps);
  const line: [number, number][] = [];
  const turns: Turn[] = [];
  const reach = mode === "foot" ? 60 : 80;
  let gone = 0;
  for (const s of steps) {
    const { type, modifier, exit, bearing_before, location } = s.maneuver;
    const matters = !quiet.has(type) && !/^exit (roundabout|rotary)/.test(type) && (isRound(type) || !(isStraight(s) || (type === "continue" && /slight/.test(modifier ?? ""))));
    if (matters) {
      const where = at(location);
      const near = turns.at(-1) && gone - turns.at(-1)!.at < 12 && turns.at(-1)!.turn === modifier;
      if (!near) turns.push({ at: gone, turn: isRound(type) ? "roundabout" : modifier!, exit, onto: s.name, landmark: landmarkFor(where, bearing_before, pois, reach), ...where, short: "" });
    }
    for (const c of s.geometry.coordinates) { const l = line.at(-1); if (!l || l[0] !== c[0] || l[1] !== c[1]) line.push(c); }
    gone += s.distance;
  }
  // The same landmark for two turns in a row would confuse people: the closer turn keeps it.
  for (let i = 1; i < turns.length; i++) if (turns[i].landmark && turns[i].landmark!.name === turns[i - 1].landmark?.name) turns[i].landmark = null;

  // On which side is the door when we arrive?
  let arriveSide: Trip["arriveSide"] = null;
  const b = line.at(-1), a = [...line].reverse().find((p) => b && m(at(p), at(b)) > 8);
  if (a && b && m(at(b), to) > 5) {
    const c = (b[0] - a[0]) * (to.lat - b[1]) - (b[1] - a[1]) * (to.lng - b[0]);
    arriveSide = c > 0 ? "left" : "right";
  }
  const trip: Trip = { mode, meters: route.distance, seconds: route.duration, line, turns, cues: [], arriveSide, levels: [], road: [], leave: [], empty: route.duration, live: false, rain: false };
  for (const t of turns) t.short = shortText(t, lang);
  trip.cues = makeCues(trip, pois, warnings, to, lang, startName);
  return trip;
}

/* ---------- 3. What Dapi says ---------- */

const say = {
  en: {
    dir: { left: "turn left", right: "turn right", "slight left": "keep left", "slight right": "keep right", "sharp left": "make a sharp left", "sharp right": "make a sharp right", uturn: "make a U-turn", straight: "go straight" } as Record<string, string>,
    exit: (n: number) => `take the ${["first", "second", "third", "fourth", "fifth"][n - 1] ?? n + "th"} exit at the roundabout`,
    side: { left: "left", right: "right" },
  },
  bis: {
    dir: { left: "liko sa wala", right: "liko sa tuo", "slight left": "wala gamay", "slight right": "tuo gamay", "sharp left": "liko pag-ayo sa wala", "sharp right": "liko pag-ayo sa tuo", uturn: "mag U-turn", straight: "diretso lang" } as Record<string, string>,
    exit: (n: number) => `sa rotunda, gawas sa ika-${n} nga exit`,
    side: { left: "wala", right: "tuo" },
  },
};
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
// Some places need a word more, so people know what to look for.
export const spoken = (l: Pick<Landmark, "name" | "type">, lang: Lang) => {
  const name = l.name.replace(/\s*[(|].*$|\s+[-–]\s.*$/, "").replace(/&/g, lang === "en" ? "and" : "ug").trim() || l.name;
  if (l.type === "fuel" && !/station|gas/i.test(name)) return lang === "en" ? `the ${name} station` : `${name} nga gasolinahan`;
  if (/^(shop|convenience|bank)$/.test(l.type) && name.split(" ").length === 1 && !famous.test(name)) return lang === "en" ? `the ${name} ${l.type === "bank" ? "bank" : "store"}` : `${name}`;
  // People say "the Jollibee", not "Jollibee Banilad Town Centre Branch", and never "the Ayala".
  const brand = name.match(chain)?.[0];
  if (brand) return lang === "en" ? `the ${brand}` : brand;
  if (lang === "en" && (/^(place_of_worship|church|bakery|pharmacy|school|hospital|police|fire_station|town_hall|convenience|supermarket)$/.test(l.type)) && !/^(the|our|san|santa|santo|st\.?|saint) /i.test(name)) return `the ${name}`;
  return name;
};
const chain = /^(jollibee|mc ?donald'?s?|mcdo\b|kfc|chowking|mang inasal|greenwich|starbucks|bo'?s coffee|dunkin'?(?: donuts)?|goldilocks|red ribbon|max'?s|shakey'?s?|yellow cab|7.?eleven|ministop|uncle john'?s?|mercury drug|watsons|rose pharmacy|savemore|puregold|bdo|bpi|metrobank|landbank|cebuana lhuillier|m ?lhuillier|palawan)\b/i;
const road = (s: string) => s.replace(/\bSt\.?$/i, "Street").replace(/\bAve\.?$/i, "Avenue").replace(/\bRd\.?$/i, "Road").replace(/\bGov\.?\b/i, "Governor").replace(/\bGen\.?\b/i, "General");
export function meters(n: number, lang: Lang = "en") {
  if (n >= 950) { const km = (Math.round(n / 100) / 10).toString(); return lang === "en" ? `${km} ${km === "1" ? "kilometer" : "kilometers"}` : `${km} ka kilometro`; }
  const r = n < 100 ? Math.max(10, Math.round(n / 10) * 10) : Math.round(n / 50) * 50;
  return lang === "en" ? `${r} meters` : `${r} ka metro`;
}
export const action = (t: Turn, lang: Lang) => (t.turn === "roundabout" ? say[lang].exit(t.exit ?? 1) : say[lang].dir[t.turn] ?? say[lang].dir.straight);

function shortText(t: Turn, lang: Lang) {
  const l = t.landmark && spoken(t.landmark, lang);
  if (!l) return cap(action(t, lang)) + (t.onto ? (lang === "en" ? ` onto ${road(t.onto)}` : ` sa ${road(t.onto)}`) : "");
  if (lang === "en") return cap(action(t, lang)) + { at: ` at ${l}`, after: ` after ${l}`, before: ` before ${l}` }[t.landmark!.where];
  return { at: `Sa ${l}, `, after: `Paglapas sa ${l}, `, before: `Sa dili pa ang ${l}, ` }[t.landmark!.where] + action(t, lang);
}

function makeCues(trip: Trip, pois: Poi[], warnings: { lat: number; lng: number; kind: string }[], to: Point & { name: string }, lang: Lang, startName: string): Cue[] {
  const { mode, turns } = trip, en = lang === "en";
  const early = { car: 260, motor: 230, bike: 140, foot: 70 }[mode], close = { car: 50, motor: 45, bike: 30, foot: 15 }[mode], long = { car: 600, motor: 600, bike: 400, foot: 250 }[mode];
  const cues: Cue[] = [], total = trip.line.length ? lengthOf(trip.line) : trip.meters;
  const side = (s: "left" | "right") => say[lang].side[s];
  const on = (t: Turn) => (t.onto ? (en ? ` onto ${road(t.onto)}` : `, ngadto sa ${road(t.onto)}`) : "");

  // Said by a friend in the next seat, not by a machine. A few ways to say each thing, so it never sounds like a recording.
  // Hello
  const first = turns[0], firstAt = first?.at ?? total, name = to.name;
  cues.push({ at: 0, turn: 0, kind: "start", say: en
    ? `Okay, let's go to ${name}. ${firstAt > early ? `Just go straight first, for about ${meters(firstAt)}.` : first ? "Your first turn is close, so take it slow." : "It's just straight ahead."}`
    : `Sige, larga na ta sa ${name}. ${firstAt > early ? `Diretso lang usa, mga ${meters(firstAt, lang)}.` : first ? "Duol ra ang una nga liko, hinay-hinay lang." : "Diretso lang ni."}` });

  turns.forEach((t, i) => {
    const before = turns[i - 1]?.at ?? 0, leg = t.at - before, l = t.landmark, L = l && spoken(l, lang), act = action(t, lang), doing = act.replace(/^turn /, "");
    const pick = <T,>(...ways: T[]) => ways[i % ways.length];
    // Get ready
    if (leg > early * 0.75) {
      const d = Math.min(early, leg - 25), far = meters(d, lang), there = l && { at: en ? "right there" : "diha dapit", after: en ? "just after it" : "paglapas ana", before: en ? "just before it" : "sa dili pa na" }[l.where];
      cues.push({ at: t.at - d, turn: i, kind: "ready", say: l
        ? en
          ? pick(`Okay, in about ${far} you'll see ${L} on your ${l.side}. ${cap(act)} ${there}.`, `Watch for ${L}, it's coming up on your ${l.side}. We ${act} ${there}.`, `See if you can spot ${L} on your ${l.side}. When you do, ${act} ${there}.`)
          : pick(`Sa unahan, mga ${far}, naay ${L} sa imong ${side(l.side)}. ${cap(act)} ${there}.`, `Bantayi ang ${L}, naa ra na sa ${side(l.side)}. ${cap(act)} ${there}.`, `Tan-awa kung makita nimo ang ${L} sa ${side(l.side)}. Unya ${act} ${there}.`)
        : en ? pick(`In about ${far}, ${act}${on(t)}.`, `Your next one's coming up. ${cap(act)}${on(t)} in ${far}.`) : pick(`Mga ${far} pa, ${act}${on(t)}.`, `Hapit na ang sunod. ${cap(act)}${on(t)}, mga ${far}.`) });
    }
    // Do it now
    const next = turns[i + 1], quick = next && next.at - t.at < early * 0.75;
    const then = quick ? (en ? ` And right after that, ${action(next, lang)}${next.landmark ? ` ${{ at: "at", after: "past", before: "before" }[next.landmark.where]} ${spoken(next.landmark, lang)}` : ""}.` : ` Unya dayon, ${action(next, lang)}${next.landmark ? ` duol sa ${spoken(next.landmark, lang)}` : ""}.`) : "";
    cues.push({ at: Math.max(before + 4, t.at - close), turn: i, kind: "now", say: (l
      ? en
        ? { at: pick(`There's ${L}. ${cap(act)} here${on(t)}.`, `Okay, ${doing} here, at ${L}.`), after: pick(`That's ${L}. Go past it, then ${act}${on(t)}.`, `Okay, just past ${L}, ${act}${on(t)}.`), before: pick(`${cap(act)} now, before you reach ${L}.`, `Okay, ${act} here. Don't go as far as ${L}.`) }[l.where]
        : { at: pick(`Naa ra ang ${L}. ${cap(act)} dinhi${on(t)}.`, `Sige, ${act} dinhi sa ${L}.`), after: pick(`Kana na ang ${L}. Palapsa lang, unya ${act}${on(t)}.`, `Paglapas sa ${L}, ${act} dayon${on(t)}.`), before: pick(`${cap(act)} na. Ayaw na paabta ang ${L}.`, `Sige, ${act} dinhi, sa dili pa ang ${L}.`) }[l.where]
      : en ? pick(`Okay, ${act} here${on(t)}.`, `${cap(act)} now${on(t)}.`) : pick(`Sige, ${act} dinhi${on(t)}.`, `${cap(act)} na${on(t)}.`)) + then });
  });

  // Long straight parts: tell people what they will pass, so they know they are still right.
  [0, ...turns.map((t) => t.at)].forEach((from, i) => {
    const until = turns[i]?.at ?? total;
    if (until - from < long) return;
    // One landmark for every stretch, so a long road is never silent and never a tour.
    const found = [], stretch = mode === "foot" ? 450 : 800;
    for (let a = from + long * 0.35; a < until - early * 1.3; a += stretch) {
      const p = passing(trip.line, pois, a, Math.min(a + stretch, until - early * 1.3), mode === "foot" ? 45 : 85, found.map((x) => x.poi.name));
      if (p && p.at - (found.at(-1)?.at ?? -1e9) > stretch * 0.4) found.push(p);
    }
    found.forEach((pass, n) => {
      const d = spoken(pass.poi, lang);
      cues.push({ at: pass.at - (mode === "foot" ? 25 : 70), turn: i, kind: "straight", say: en ? [`You'll pass ${d} on your ${pass.side}. Just keep going.`, `See ${d} on your ${pass.side}? We're good, keep going straight.`, `Still straight. That's ${d} on your ${pass.side}.`][(i + n) % 3] : [`Maagian nimo ang ${d} sa ${side(pass.side)}. Diretso lang.`, `Naa na ang ${d} sa ${side(pass.side)}, sakto ta. Diretso lang gihapon.`][(i + n) % 2] });
    });
    if (!found.length && i) cues.push({ at: from + (mode === "foot" ? 25 : 80), turn: i, kind: "straight", say: en ? `Good. Now it's straight for about ${meters(until - from)}.` : `Okay na. Diretso lang ta, mga ${meters(until - from, lang)}.` });
  });

  // Street notes from neighbors. Only our own words are spoken, never what a stranger typed.
  const heads: Record<string, [string, string]> = {
    flood: ["Careful here. People say this part floods when it rains hard.", "Hinay-hinay dinhi. Mobaha daw ni kung kusog ang uwan."],
    water: ["Careful. Somebody just reported a flood up ahead.", "Bantay. Naay baha sa unahan, bag-o ra gi-report."], // today, not the usual flood spot
    traffic: ["There's traffic up ahead. People just reported it.", "Naay traffic sa unahan. Bag-o ra gi-report."],
    crash: ["Slow down. People reported an accident ahead.", "Hinay-hinay. Naay aksidente sa unahan, ingon sa uban."],
    closed: ["Careful. People say the road ahead is closed.", "Bantay. Sirado daw ang dalan sa unahan."],
    works: ["There are road works ahead, so take it slow.", "Naay gitrabaho nga dalan sa unahan. Hinay-hinay lang."],
    dark: ["Careful here. People say it gets really dark at night.", "Hinay-hinay dinhi. Ngitngit daw ni sa gabii."],
  };
  const told = new Set<string>();
  for (const w of warnings) {
    const kind = w.kind === "flood" && "minutes" in w ? "water" : w.kind;
    if (!heads[kind] || told.has(kind)) continue;
    const s = snap(trip.line, w);
    if (s.off > 40) continue;
    told.add(kind);
    cues.push({ at: Math.max(5, s.along - (mode === "foot" ? 60 : 160)), turn: turns.findIndex((t) => t.at > s.along), kind: "warn", say: heads[kind][en ? 0 : 1] });
  }

  // Almost there, and hello
  const lastTurn = turns.at(-1)?.at ?? 0, lastRoad = turns.length ? total - lastTurn : total, door = trip.arriveSide;
  if (lastRoad > early * 0.75 && total > early) cues.push({ at: total - Math.min(early * 0.8, lastRoad - 20), turn: -1, kind: "near", say: en ? `Hapit na, we're almost there. ${name} is just ahead${door ? `, on your ${door}` : ""}.` : `Hapit na ta. Naa ra sa unahan ang ${name}${door ? `, sa imong ${side(door)}` : ""}.` });
  const beside = pois.filter((p) => p.name.toLowerCase() !== name.toLowerCase() && !useless.test(p.type) && famous.test(p.name) && m(p, to) < 45).sort((a, b) => m(a, to) - m(b, to))[0];
  cues.push({ at: Math.max(0, total - (mode === "foot" ? 12 : 25)), turn: -1, kind: "end", say: en
    ? `And we're here. ${name} is ${door ? `on your ${door}` : "right here"}${beside ? `, beside ${spoken(beside, lang)}` : ""}.`
    : `Naabot na ta. Naa ${door ? `sa imong ${side(door)}` : "dinhi"} ang ${name}${beside ? `, tapad sa ${spoken(beside, lang)}` : ""}.` });

  // In order, and never two sentences on top of each other: turning always wins over chatting.
  const room = { car: 90, motor: 80, bike: 45, foot: 14 }[mode], weight = { start: 5, now: 5, end: 5, ready: 4, warn: 3, near: 2, straight: 1 };
  cues.sort((a, b) => a.at - b.at || weight[b.kind] - weight[a.kind]);
  return cues.filter((c) => weight[c.kind] >= 4 || !cues.some((o) => o !== c && weight[o.kind] > weight[c.kind] && o.at - c.at < room && c.at - o.at < room));
}

/* ---------- 4. Measuring along a line. The phone uses these too. ---------- */

export const lengthOf = (line: [number, number][]) => line.reduce((n, p, i) => (i ? n + m(at(line[i - 1]), at(p)) : 0), 0);
export const bearing = (a: [number, number], b: [number, number]) => {
  const x = (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), y = b[1] - a[1];
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
};
// Puts a point onto the route: how far along, how far off, and which way the road goes there.
// "from" and "until" keep it honest when the route passes the same spot twice.
export function snap(line: [number, number][], p: Point, from = 0, until = Infinity) {
  const k = Math.cos((p.lat * Math.PI) / 180) * 111320;
  let best = { along: 0, off: Infinity, lng: p.lng, lat: p.lat, bearing: 0 }, gone = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    const dx = (bx - ax) * k, dy = (by - ay) * 110574, len = Math.hypot(dx, dy);
    if (!len) continue;
    if (gone + len >= from && gone <= until) {
      const t = Math.max(0, Math.min(1, ((p.lng - ax) * k * dx + (p.lat - ay) * 110574 * dy) / (len * len)));
      const off = Math.hypot(ax * k + dx * t - p.lng * k, ay * 110574 + dy * t - p.lat * 110574);
      if (off < best.off - 0.01) best = { along: gone + len * t, off, lng: ax + (bx - ax) * t, lat: ay + (by - ay) * t, bearing: bearing(line[i - 1], line[i]) };
    }
    gone += len;
  }
  return best;
}
export function pointAt(line: [number, number][], meters: number) {
  let gone = 0;
  for (let i = 1; i < line.length; i++) {
    const len = m(at(line[i - 1]), at(line[i]));
    if (len && gone + len >= meters) {
      const t = (meters - gone) / len, [a, b] = [line[i - 1], line[i]];
      return { lng: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t, bearing: bearing(a, b), index: i };
    }
    gone += len;
  }
  const z = line.at(-1) ?? [0, 0], y = line.at(-2) ?? z;
  return { lng: z[0], lat: z[1], bearing: bearing(y, z), index: line.length - 1 };
}
// The best-known place we pass between two points of the route.
function passing(line: [number, number][], pois: Poi[], from: number, until: number, reach: number, skip: string[]) {
  let best: { score: number; at: number; side: "left" | "right"; poi: Poi } | null = null;
  if (until <= from) return null;
  for (const poi of pois) {
    if (!famous.test(poi.name) && (known[poi.type] ?? 0) < 24) continue;
    if (poi.name.length > 32 || skip.includes(poi.name)) continue;
    const s = snap(line, poi, from, until);
    if (s.off > reach || s.along < from || s.along > until) continue;
    const score = (famous.test(poi.name) ? 45 : 0) + (known[poi.type] ?? 4) - s.off * 0.3;
    const rad = (s.bearing * Math.PI) / 180;
    const right = (poi.lng - s.lng) * Math.cos((s.lat * Math.PI) / 180) * Math.cos(rad) - (poi.lat - s.lat) * Math.sin(rad);
    if (score > (best?.score ?? 0)) best = { score, at: s.along, side: right >= 0 ? "right" : "left", poi };
  }
  return best;
}
