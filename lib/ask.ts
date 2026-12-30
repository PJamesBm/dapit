import type { Point } from "./geo";
import { action, cap, meters, snap, spoken, type Lang, type Landmark, type Mode, type Poi, type Turn } from "./nav";

/* TALKING BACK. "There's a Jollibee here, do I turn right?" goes in, "Yes, turn right just after it." comes out.
   No AI service: it finds the place you mean along your own route, checks the next turns, and compares. So it cannot make things up. */

export type Asked = {
  text: string; lang: Lang; mode: Mode; to: string;
  line: [number, number][]; // the road, from a little behind you to a few kilometers ahead
  me: number; // where you are on that line, in meters
  left: { meters: number; seconds: number }; // what is left of the whole trip
  turns: Turn[]; // the coming turns, with "at" measured on that same line
  jam?: { at: number; meters: number; heavy: boolean } | null; // the next slow piece of road, from where you are
  door: "left" | "right" | null;
  off: number; // how far you are from the road we planned, in meters
  road: string; // the road you are on, if known
};
type Found = { name: string; type: string; at: number; side: "left" | "right" };

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const glued = (s: string) => plain(s).replace(/ /g, "");
// What phones write when they mishear a name, and nicknames people use.
const alias: [RegExp, string][] = [[/\bjoll?[yi]e?\s?bee?s?\b|\bjolibee\b|\bjabee\b|\bjollibees\b/g, "jollibee"], [/\bmc\s?do(?:nalds?)?s?\b|\bmac\s?do\b|\bmakdo\b/g, "mcdonalds"], [/\b7\s?(?:11|eleven)\b|\bseven\s?eleven\b/g, "7 eleven"], [/\bmang in ?asal\b/g, "mang inasal"], [/\bchow king\b/g, "chowking"], [/\bmercury\b(?! drug)/g, "mercury drug"], [/\bstar ?bucks\b/g, "starbucks"], [/\bm\.? ?l(?:huillier|hulier)?\b(?=.*pawn|$)/g, "m lhuillier"], [/\bpet ?ron\b/g, "petron"], [/\bcal ?tex\b/g, "caltex"], [/\bgaisanos?\b/g, "gaisano"]];
// Kinds of places people point at without a name.
const kinds: [RegExp, RegExp, string, string][] = [
  [/\b(gas(?:oline)? ?station|gasolinahan|gasolina|petrol|gas up)\b/, /fuel|gas_station/, "gas station", "gasolinahan"], [/\b(church|simbahan|chapel|kapilya)\b/, /church|place_of_worship|worship/, "church", "simbahan"],
  [/\b(school|eskwelahan|university|college)\b/, /school|college|university/, "school", "eskwelahan"], [/\b(hospital|ospital)\b/, /hospital/, "hospital", "ospital"], [/\b(pharmacy|drug ?store|botika)\b/, /pharmac|drug_store/, "pharmacy", "botika"],
  [/\b(bank|bangko|atm)\b/, /bank|\batm\b/, "bank", "bangko"], [/\b(mall)\b/, /mall|department_store/, "mall", "mall"], [/\b(convenience store|sari ?sari)\b/, /convenience/, "convenience store", "tindahan"], [/\b(bakery|panaderia|bakeshop)\b/, /bakery/, "bakery", "panaderia"],
  [/\b(market|palengke|merkado)\b/, /market/, "market", "merkado"], [/\b(cafe|coffee)\b/, /cafe|coffee/, "cafe", "kapehan"], [/\b(police)\b/, /police/, "police station", "police station"],
];

/** Every place along the road that fits the words of the question. */
export function places(a: Asked, pois: Poi[]): { named: Found[]; word: string; kind: (typeof kinds)[number] | null } {
  let q = ` ${plain(a.text)} `; for (const [r, name] of alias) q = q.replace(r, name);
  const flat = glued(q), kind = kinds.find(([r]) => r.test(q)) ?? null, hits: (Found & { fit: number; off: number })[] = [];
  let word = "";
  for (const p of pois) {
    const name = glued(p.name), short = glued(p.name.split(/[-–,(|]/)[0]), lead = glued(p.name.split(" ").slice(0, 2).join(" ")), one = glued(p.name.split(" ")[0]);
    const fit = short.length > 3 && flat.includes(short) ? 4 : lead.length > 5 && flat.includes(lead) ? 3 : one.length > 4 && !common.has(one) && new RegExp(`\\b${one}\\b`).test(q) ? 2 : near(q, one) && one.length > 5 ? 1.5 : kind && kind[1].test(p.type) ? 1 : 0;
    if (!fit) continue;
    const s = snap(a.line, p); if (s.off > 110 || name.length > 60) continue;
    const rad = (s.bearing * Math.PI) / 180, right = (p.lng - s.lng) * Math.cos((s.lat * Math.PI) / 180) * Math.cos(rad) - (p.lat - s.lat) * Math.sin(rad);
    hits.push({ name: p.name, type: p.type, at: s.along, side: right >= 0 ? "right" : "left", fit, off: s.off });
  }
  const best = Math.max(0, ...hits.map((h) => h.fit)), fits = hits.filter((h) => (best >= 2 ? h.fit >= 2 : h.fit === best)).sort((x, y) => x.at - y.at);
  // The same shop can be on two lists. Within 60 meters it is one place.
  const named = fits.filter((h, i) => !fits.slice(0, i).some((o) => Math.abs(o.at - h.at) < 60 && glued(o.name).slice(0, 5) === glued(h.name).slice(0, 5)));
  // A known name that is not on this road at all: better to say so than to guess.
  if (best < 2) word = q.match(/\b(jollibee|mcdonalds|7 eleven|chowking|mang inasal|kfc|starbucks|mercury drug|petron|shell|caltex|gaisano|ayala|sm|robinsons|bdo|bpi|metrobank|landbank|watsons|goldilocks|red ribbon|greenwich)\b/)?.[1] ?? "";
  return { named: word ? [] : named, word, kind };
}
const common = new Set("the city cebu saint santo santa san new golden hotel house store shop national central grand street right left turn here there straight where first".split(" "));
function near(q: string, w: string) { return w.length > 5 && q.split(" ").some((t) => t[0] === w[0] && Math.abs(t.length - w.length) < 2 && edits(t, w) === 1); }
function edits(a: string, b: string) { let r = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = n; } return r[b.length]; }

const way = (t: string) => (/left/.test(t) ? "left" : /right/.test(t) ? "right" : /uturn/.test(t) ? "uturn" : t === "roundabout" ? "roundabout" : "straight");
const pretty = (w: string) => ({ mcdonalds: "McDonald's", kfc: "KFC", sm: "SM", bdo: "BDO", bpi: "BPI", "7 eleven": "7-Eleven" })[w] ?? w.replace(/\b[a-z]/g, (c) => c.toUpperCase());

export function answer(a: Asked, pois: Poi[]): string {
  const en = a.lang === "en", say = (x: string, y: string) => (en ? x : y), q = ` ${plain(a.text)} `, has = (r: RegExp) => r.test(q);
  const left = Math.max(0, a.left.meters), mins = Math.max(1, Math.round(a.left.seconds / 60)), next = a.turns.find((t) => t.at > a.me - 12) ?? null;
  const gap = (n: number) => Math.max(0, n - a.me), dist = (n: number) => meters(gap(n), a.lang);
  // Two Jollibees before the turn? Then it says "the second Jollibee".
  const mark = (l: Landmark) => {
    const name = spoken(l, a.lang), brand = glued(l.name).slice(0, 6), end = snap(a.line, l).along, seen: number[] = [];
    for (const p of pois) if (glued(p.name).startsWith(brand)) { const s = snap(a.line, p); if (s.off < 110 && s.along > a.me - 10 && s.along < end - 85 && !seen.some((x) => Math.abs(x - s.along) < 85)) seen.push(s.along); }
    const nth = seen.length; return nth && nth < 4 ? say(`the ${["", "second", "third", "fourth"][nth]} ${name.replace(/^the /, "")}`, `${["", "ikaduhang", "ikatulong", "ikaupat nga"][nth]} ${name}`) : name;
  };
  const where = (t: Turn) => (t.landmark ? say({ at: ` at ${mark(t.landmark)}`, after: ` just after ${mark(t.landmark)}`, before: ` just before ${mark(t.landmark)}` }[t.landmark.where], { at: ` sa ${mark(t.landmark)}`, after: ` paglapas sa ${mark(t.landmark)}`, before: ` sa dili pa ang ${mark(t.landmark)}` }[t.landmark.where]) : t.onto ? say(` onto ${t.onto}`, ` sa ${t.onto}`) : "");
  const whatsNext = () => (next ? (gap(next.at) < 45 ? say(`${cap(action(next, "en"))} here${where(next)}.`, `${cap(action(next, "bis"))} dinhi${where(next)}.`) : say(`Your next turn is in ${dist(next.at)}. ${cap(action(next, "en"))}${where(next)}.`, `Mga ${dist(next.at)} pa ang sunod. ${cap(action(next, "bis"))}${where(next)}.`)) : say(`No more turns. Just go straight for ${meters(left)}, and we're there.`, `Wala nay liko. Diretso lang, mga ${meters(left, "bis")}, abot na ta.`));

  // Far from the road we planned: the honest answer is "wait".
  if (a.off > 60) return say("Hold on, we're off the route. Give me a second to find the way.", "Kadiyot lang, nawala ta sa ruta. Pangitaon nako ang dalan.");

  const dir = has(/\b(right|tuo|kanan|too)\b/) && !has(/\b(is (?:this|that|it) right|right way|right track|right road)\b/) ? "right" : has(/\b(left|wala|kaliwa)\b/) ? "left" : has(/\b(straight|diretso|deretso|derecho|dretso)\b/) ? "straight" : has(/\bu ?turn\b/) ? "uturn" : "";
  const f = places(a, pois), ahead = f.named.filter((x) => x.at > a.me - 70), spot = ahead[0] ?? f.named.at(-1);
  const turning = !!dir || (!!f.named.length && has(/\b(this one|that one|the next|next one|mao ba|mao ni)\b/)) || has(/\b(turn|liko|moliko|likoan|mo ?liko|liliko|kumaliwa|kumanan)\b/), isWhere = has(/\b(where|when|asa|kanus a|saan|kailan|which|what)\b/);

  if (has(/\b(did (?:i|we) miss|missed|nalapas|nilapas|nalabyan)\b/)) return say(`No, you're good. ${whatsNext()}`, `Wala, sakto ra ta. ${whatsNext()}`);
  // "Is there traffic?"
  if (has(/\b(traffic|trapik|traffik|jam|busy|heavy|huot|slow)\b/)) {
    const j = a.jam; if (!j) return say("No, the roads ahead are usually clear at this hour.", "Wala ra, hawan ra kasagaran ang dalan karong orasa.");
    return j.at < 60 ? say(`Yes, you're in it now. It's usually ${j.heavy ? "heavy" : "slow"} for ${meters(j.meters)} more.`, `Oo, naa na ta sa traffic. Mga ${meters(j.meters, "bis")} pa.`) : say(`Yes, it's usually ${j.heavy ? "heavy" : "slow"} in ${dist(j.at)}, for about ${meters(j.meters)}.`, `Oo, kasagaran ${j.heavy ? "grabe" : "hinay"} ang traffic mga ${meters(j.at, "bis")} gikan dinhi.`);
  }
  if (has(/\bleft or right\b|\bright or left\b|\b(wala o tuo|tuo o wala|kaliwa o kanan|kanan o kaliwa)\b/) && !spot) return next && gap(next.at) > 400 ? say(`Neither yet, just go straight. ${whatsNext()}`, `Diretso lang sa. ${whatsNext()}`) : whatsNext();
  // "Is the Jollibee on the left?"
  if (spot && dir && dir !== "straight" && !has(/\b(turn|liko|moliko|go|adto|do i|should i|mo|i|we|ako|ko|ta|tayo)\b/) && has(/\b(is|on|naa|nasa|ba|side)\b/) && !has(/\bhere\b/)) {
    const yes = spot.side === dir, n = spoken(spot, a.lang);
    return yes ? say(`Yes, ${n} is on your ${spot.side}.`, `Oo, naa sa ${dir === "left" ? "wala" : "tuo"} ang ${n}.`) : say(`No, ${n} is on your ${spot.side}.`, `Dili, naa sa ${spot.side === "left" ? "wala" : "tuo"} ang ${n}.`);
  }

  // "Do I turn right at the Jollibee?" and "Do I turn here?"
  if (turning && !(isWhere && !spot && !has(/\b(here|this|dinhi|diri|ani)\b/))) {
    if (f.word) return say(`I don't see a ${pretty(f.word)} on our way. ${whatsNext()}`, `Wala koy makita nga ${pretty(f.word)} sa atong agianan. ${whatsNext()}`);
    if (spot && spot.at < a.me - 70) return say(`We already passed ${spoken(spot, "en")}. ${whatsNext()}`, `Nilapas na ta sa ${spoken(spot, "bis")}. ${whatsNext()}`);
    const at = spot ? spot.at : a.me, reach = spot ? 85 : 130;
    const same = (t: Turn) => !!spot && !!t.landmark && glued(t.landmark.name).slice(0, 6) === glued(spot.name).slice(0, 6) && Math.abs(t.at - at) < 140;
    const t = a.turns.filter((x) => x.at > a.me - 25).find((x) => same(x) || (spot ? Math.abs(x.at - at) <= reach : x.at - a.me <= reach)) ?? null;
    const n = spot && spoken(spot, a.lang), brand = spot && glued(spot.name).slice(0, 6);
    if (t) {
      const real = way(t.turn), act = action(t, a.lang), place = spot ? (t.landmark && same(t) ? { at: say("right there", "diha dapit"), after: say("just after it", "paglapas ana"), before: say("just before it", "sa dili pa na") }[t.landmark.where] : t.at > at + 18 ? say(`just past ${n}`, `paglapas sa ${n}`) : t.at < at - 18 ? say(`just before ${n}`, `sa dili pa ang ${n}`) : say("right there", "diha dapit")) : gap(t.at) < 40 ? say("here", "dinhi") : say(`in ${dist(t.at)},${where(t)}`, `mga ${dist(t.at)} pa,${where(t)}`);
      if (real === "roundabout") return say(`There's a roundabout. ${cap(act)}.`, `Naay rotunda. ${cap(act)}.`);
      if (!dir || dir === real) return say(`Yes, ${act} ${place}.`, `Oo, ${act} ${place}.`);
      return dir === "straight" ? say(`No, not straight. ${cap(act)} ${place}.`, `Dili diretso. ${cap(act)} ${place}.`) : say(`No, ${real === "uturn" ? "make a U-turn" : `it's ${real}`}. ${real === "uturn" ? cap(place) : `${cap(act)} ${place}`}.`, `Dili, ${real === "left" ? "wala" : real === "right" ? "tuo" : "U-turn"}. ${cap(act)} ${place}.`);
    }
    // No turn there. Is it the next one with the same name? In Cebu there is always another Jollibee.
    const twin = brand && a.turns.find((x) => x.at > at + 85 && x.landmark && glued(x.landmark.name).slice(0, 6) === brand);
    if (twin && dir !== "straight") return say(`No, not this one. We ${action(twin, "en")} at the next ${pretty(plain(twin.landmark!.name).split(" ")[0])}, in ${dist(twin.at)}.`, `Dili pa ni. Sa sunod nga ${pretty(plain(twin.landmark!.name).split(" ")[0])} pa ta, ${action(twin, "bis")}. Mga ${dist(twin.at)} pa.`);
    if (dir === "straight") return say(`Yes, keep going straight${spot ? ` past ${n}` : ""}. ${next ? whatsNext() : ""}`.trim(), `Oo, diretso lang${spot ? `, lapas sa ${n}` : ""}. ${next ? whatsNext() : ""}`.trim());
    return say(`No, ${spot ? `go straight past ${n}` : "not here, keep going straight"}. ${whatsNext()}`, `Dili, ${spot ? `diretso lang lapas sa ${n}` : "diretso lang sa"}. ${whatsNext()}`);
  }

  if (has(/\b(thank|thanks|salamat)\b/)) return say("Anytime. Drive safe.", "Walay sapayan. Pag-amping.");
  if (has(/\b(right way|right track|right road|lost|wrong way|sakto ba|sakto ta|nawala|naligaw|did (?:i|we) miss|missed|nalapas|nilapas)\b/) || has(/\b(is this|is that) (?:right|correct)\b/)) return say(`Yes, we're good. ${whatsNext()}`, `Oo, sakto ta. ${whatsNext()}`);
  if (has(/\b(how (?:far|long|many|much)|layo|dugay|minutes?|minuto|minutos|eta|what time|are we there|there yet|hapit na|malapit na|abot|pila|kilometers?|remaining)\b/) && !f.named.length && !f.kind) {
    if (has(/\b(there yet|hapit na|malapit na|naabot)\b/)) return left < 300 ? say(`Yes, almost. Just ${meters(left)} more.`, `Oo, hapit na. Mga ${meters(left, "bis")} na lang.`) : say(`Not yet. About ${mins} more ${mins === 1 ? "minute" : "minutes"}, ${meters(left)}.`, `Wala pa. Mga ${mins} ka minuto pa, ${meters(left, "bis")}.`);
    return say(`About ${mins} ${mins === 1 ? "minute" : "minutes"} more, ${meters(left)}, with the usual traffic.`, `Mga ${mins} ka minuto pa, ${meters(left, "bis")}, apil na ang naandan nga traffic.`);
  }
  if (has(/\b(which side|what side|asa dapit|left or right|right or left)\b/) && !spot) return a.door ? say(`${a.to} will be on your ${a.door}.`, `Naa sa ${a.door === "left" ? "wala" : "tuo"} ang ${a.to}.`) : say(`${a.to} is right at the end of the road.`, `Naa ra sa tumoy ang ${a.to}.`);
  if (has(/\b(what|which|unsa|unsang|asa) (?:nga |ng )?(?:street|road|dalan|kalye|dalana)|street is this|road is this|dalana ni\b/)) return a.road ? say(`We're on ${a.road}.`, `Naa ta sa ${a.road}.`) : say("This road has no name on my map.", "Walay ngalan ning dalana sa akong mapa.");

  // "Is there a gas station near?" and "How far is the Petron?"
  if (f.kind || spot || f.word) {
    const x = ahead.find((p) => p.at > a.me - 10);
    if (x) return say(`${has(/\b(is there|are there|any|do you see|see)\b/) ? "Yes, there's" : "There's"} ${/^the /.test(spoken(x, "en")) ? spoken(x, "en").replace(/^the /, "a ") : spoken(x, "en")} in ${dist(x.at)}, on your ${x.side}.`, `${has(/\b(naa|naay|ba|meron|may)\b/) ? "Oo, naay" : "Naay"} ${spoken(x, "bis")} mga ${dist(x.at)}, sa ${x.side === "left" ? "wala" : "tuo"}.`);
    if (spot) return say(`We already passed ${spoken(spot, "en")}.`, `Nilapas na ta sa ${spoken(spot, "bis")}.`);
    const what = f.word ? pretty(f.word) : say(f.kind![2], f.kind![3]);
    return say(`No, I don't see a ${what} on our way.`, `Wala koy makita nga ${what} sa atong agianan.`);
  }
  if (has(/\b(next|sunod|susunod|where|asa|unsa|what now|then|saan|turn|liko)\b/)) return whatsNext();
  if (has(/\b(hi|hello|hey|kumusta|dapi)\b/)) return say("Hi! I'm here. Just ask me about the next turn.", "Hi! Naa ra ko. Pangutan-a lang ko bahin sa liko.");
  return say(`Sorry, I didn't get that. ${whatsNext()}`, `Pasensya, wala ko kasabot. ${whatsNext()}`);
}
