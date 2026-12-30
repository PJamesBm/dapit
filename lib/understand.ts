import { noFilters, type Filters } from "./filters";
import { kindList, kinds, type Kind } from "./kinds";
import { areas, towns } from "./site";
import type { Place } from "./types";

// "cheap ramen near school under 300" in, filters out.
// No AI service and no cost: it looks for words it knows, in English, Bisaya and a little Tagalog,
// takes them out of the sentence, and searches for whatever is left.

const dishes: [RegExp, string][] = [
  [/\b(ramen|sushi|japanese|udon|donburi|katsu)\b/g, "Japanese"], [/\b(korean|samgyup\w*|samgyeopsal|kimchi|bibimbap|gimbap|kimbap|tteokbokki)\b/g, "Korean"],
  [/\b(coffee|cafe|cafes|kape|kapehan|latte|milk ?tea)\b/g, "Cafe"], [/\b(bakery|bread|pandesal|pan de sal|panaderia|tinapay)\b/g, "Bakery"],
  [/\b(pizza|pasta|italian)\b/g, "Italian"], [/\b(burger|burgers|fried chicken|american)\b/g, "American"], [/\b(bbq|barbecue|barbeque|sinugba|sugba|inihaw|inasal)\b/g, "Barbecue"],
  [/\b(lechon)\b/g, "Lechon"], [/\b(seafood|isda|sutukil|crab|shrimp|fish)\b/g, "Seafood"], [/\b(chinese|dimsum|dim sum|siomai|noodles|mami)\b/g, "Chinese"],
  [/\b(vegan|vegetarian|veggie|utanon)\b/g, "Vegetarian"], [/\bhalal\b/g, "Halal"], [/\b(indian|curry|biryani)\b/g, "Indian"], [/\b(dessert|desserts|ice cream|cake|cakes|halo-?halo|sweets)\b/g, "Desserts"], [/\b(filipino|pinoy|bisaya food)\b/g, "Filipino"],
];
const rooms: [RegExp, string][] = [
  [/\b(dorm|dorms|dormitory)\b/g, "Dorm"], [/\b(bed ?space|bedspacer|bed ?spacing)\b/g, "Bedspace"], [/\b(studio|studios|condo|condos)\b/g, "Studio"], [/\b(apartment|apartments|apartelle)\b/g, "Apartment"], [/\b(house and lot|house|houses|balay)\b/g, "House"],
];
const jobs: [RegExp, string][] = [
  [/\b(full[- ]?time)\b/g, "Full-time"], [/\b(part[- ]?time|sideline|raket)\b/g, "Part-time"], [/\b(intern|interns|internship|ojt)\b/g, "Internship"], [/\b(contract|project[- ]based)\b/g, "Contract"], [/\b(one[- ]time|gigs?)\b/g, "One-time"],
];
const filler = /\b(i|im|i'm|we|want|wants|need|needs|looking|look|find|finding|search|show|me|us|a|an|the|some|any|for|to|of|with|and|or|please|pls|po|is|are|there|where|can|get|good|nice|place|places|something|somewhere|my|on|that|has|have|budget|pesos?|php|month|monthly|per|day|person|each|below|ko|ako|akong|this|weekend|today|tonight|tomorrow|karon|unya|gusto|kinahanglan|nangita|pangita|og|ug|nga|ang|sa|ng|na|mga|naa|asa|diin|unsa|lang|kay|hanap|naghahanap|near|nearby|around|in|at|by|duol|malapit|within)\b/g;

const money = "(?:₱|php|p)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k\\b)?";
const amount = (n: string, k?: string) => Math.round(Number(n.replace(/,/g, "")) * (k ? 1000 : 1));

export function understand(sentence: string, places: Place[] = []): { filters: Filters; nearMe: boolean; about: string } {
  let s = ` ${sentence.toLowerCase().normalize("NFC").replace(/[’`]/g, "'").replace(/[!?;"]/g, " ")} `;
  const f: Filters = { ...noFilters };
  let nearMe = false;
  // Looks for a pattern, removes it from the sentence, and says whether it was there.
  const take = (r: RegExp) => { const had = r.test(s); r.lastIndex = 0; if (had) s = s.replace(r, " "); r.lastIndex = 0; return had; };

  /* Money: "300 to 500", "under 5k", "at least 20,000" */
  const range = s.match(new RegExp(`${money}\\s*(?:to|-|–|hangtod|until)\\s*${money}`));
  if (range && amount(range[3], range[4]) > 20) { f.max = amount(range[3], range[4]); f.min = Math.min(f.max, amount(range[1], range[2] ?? (Number(range[1]) < 100 ? range[4] : undefined))); s = s.replace(range[0], " "); }
  const under = s.match(new RegExp(`\\b(?:under|below|less than|max|maximum|up to|not more than|within|budget(?: of| is)?|ubos sa|ubos|dili molapas(?: og| ug| sa)?|hangtod|mas mababa sa)\\s*${money}(?!\\s*(?:km|kilometers?|m\\b|min))`));
  if (under) { f.max = amount(under[1], under[2]); s = s.replace(under[0], " "); }
  const over = s.match(new RegExp(`\\b(?:over|above|more than|at least|min|minimum|from|labaw sa|labaw)\\s*${money}(?!\\s*(?:km|stars?))`));
  if (over) { f.min = amount(over[1], over[2]); s = s.replace(over[0], " "); }
  if (f.max == null && f.min == null) { const plain = s.match(/(?:₱|\bphp\s*)(\d[\d,]*)\s*(k\b)?|\b(\d[\d,]*)\s*(k\b)?\s*(?:pesos?|budget)\b/); if (plain) { f.max = amount(plain[1] ?? plain[3], plain[2] ?? plain[4]); s = s.replace(plain[0], " "); } }

  /* Where: "near me", "duol sa school", "in Banilad" */
  if (take(/\b(?:near|around|close to|by|duol(?: sa| nako| ra)?|malapit(?: sa)?)\s*(?:me|here|nako|dinhi|diri|akin|dito)\b|\bnearby\b|\bnear me\b|\bduol nako\b/g)) nearMe = true;
  const near = "(?:near|around|close to|beside|by|in|at|sa|duol sa|duol|malapit sa|malapit|within)\\s+(?:my\\s+|the\\s+|akong\\s+)?";
  const escape = (x: string) => x.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const p of places) {
    const names = [escape(p.label), ...(p.kind === "home" ? ["home", "house", "balay", "amo", "bahay"] : p.kind === "school" ? ["school", "campus", "eskwelahan", "university"] : p.kind === "work" ? ["work", "office", "trabaho", "opisina"] : [])];
    if (!f.area && take(new RegExp(`\\b${near}(?:${names.join("|")})\\b`, "g"))) { f.area = { type: "circle", lat: p.lat, lng: p.lng, km: 1.5, label: p.label, secret: true }; nearMe = false; }
  }
  for (const a of [...areas].sort((x, y) => y.name.length - x.name.length)) {
    const names = a.name === "Cebu IT Park" ? "(?:cebu )?it ?park" : a.name === "Cebu Business Park" ? "(?:cebu )?business park" : a.name === "Capitol Site" ? "capitol(?: site)?" : escape(a.name);
    if (!f.area && take(new RegExp(`\\b(?:${near})?${names}\\b(?:,? cebu(?: city)?)?`, "g"))) f.area = { type: "circle", lat: a.lat, lng: a.lng, km: a.km, label: a.name };
  }
  // Towns also appear in names ("San Francisco Auto Supply"), so a town counts only after "in" or "near", or at the start or end.
  for (const a of [...towns].sort((x, y) => y.name.length - x.name.length)) {
    if (f.area) break;
    const names = `${escape(a.name).replace("-", "[- ]?")}(?: city)?`;
    if (take(new RegExp(`\\b${near}${names}\\b(?:,? cebu)?`, "g")) || take(new RegExp(`^\\s*${names}\\b(?!,? cebu)|\\b${names}(?:,? cebu)?\\s*$`, "g"))) f.area = { type: "circle", lat: a.lat, lng: a.lng, km: a.km, label: a.name };
  }
  // What the sentence is about, without the money and the area. The atlas searches names with this.
  const about = s.replace(/\b(?:cheap(?:est)?|best|good|near|barato|mura|lami)\b/g, " ").replace(/\s+/g, " ").trim();
  take(/\b(?:in|sa)?\s*cebu(?: city)?\b/g);

  /* What order: cheap, best, new */
  if (take(/\b(cheap|cheapest|cheaper|affordable|barato|baratohon|pinakabarato|mura|murang|tipid|low price)\b/g)) f.sort = "price_asc";
  if (take(/\b(high(?:est)?[- ]pay(?:ing)?|well[- ]paid|big salary|dako(?:g)? sweldo)\b/g)) f.sort = "price_desc";
  if (take(/\b(best|top[- ]rated|highest rated|popular|famous|favorites?|sikat|lami|lamian|pinakalami|masarap|nindot)\b/g) && f.sort === "match") f.sort = "rating";
  if (take(/\b(new|newest|latest|just posted|bag-?o(?:ng)?|bago(?:ng)?)\b/g) && f.sort === "match") f.sort = "newest";

  /* Who and how */
  if (take(/\b(ladies|lady|women|woman|female|girls?|babae|babaye)(?: only)?\b/g)) f.who = "women";
  else if (take(/\b(men|male|boys?|gentlemen|lalaki|lalake)(?: only)?\b/g)) f.who = "men";
  if (take(/\b(?:un)?furnished\b/g)) f.furnished = !/unfurnished/i.test(sentence);
  if (take(/\b(verified|legit|trusted)\b/g)) f.verified = true;
  if (take(/\b(remote|work from home|wfh|home[- ]based)\b/g)) f.setup = "Remote"; else if (take(/\bhybrid\b/g)) f.setup = "Hybrid";

  /* What: the exact things first, then the general words */
  const pick = (list: [RegExp, string][]) => list.filter(([r]) => take(r)).map(([, v]) => v);
  // "barista job" is about work, so "work" words are checked before food words.
  const says = (k: Kind) => take(new RegExp(`\\b(?:${kinds[k].words})\\b`, "g"));
  f.jobTypes = pick(jobs);
  if (f.jobTypes.length || f.setup || says("work")) f.kind = "work";
  if (f.kind === "work") says("work");
  if (f.kind === "all" && take(/\b(?:boarding(?: house)?s?|rooms?|kwarto|kuwarto|lawak)\b/g)) f.kind = "stay";
  if (f.kind === "all") { f.stayTypes = pick(rooms); if (f.stayTypes.length) { f.kind = "stay"; says("stay"); } }
  if (f.kind === "all") { f.cuisines = pick(dishes); if (f.cuisines.length) { f.kind = "eat"; says("eat"); } }
  if (f.kind === "all") for (const k of kindList) if (says(k)) { f.kind = k; if (k === "service") f.q = (sentence.toLowerCase().match(/\b(repair|cleaning|laundry|tutor|printing|haircut)/)?.[0] ?? ""); break; }
  if (f.kind === "all" && (f.who || f.furnished)) f.kind = "stay";
  if (f.kind !== "stay") { f.who = ""; f.furnished = false; }

  const left = s.replace(/\b\d+\s*(?:km|min(?:utes)?)\b/g, " ").replace(filler, " ").replace(/[^\p{L}\p{N}'&\s-]/gu, " ").replace(/(^|\s)[-']+(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
  f.q = [f.q, left].filter(Boolean).join(" ").slice(0, 80);
  return { filters: f, nearMe, about };
}

// The parts Dapit understood, as small signs people can take away one by one.
export type Part = { key: string; text: string; without: Partial<Filters> };
export function partsOf(f: Filters): Part[] {
  const n = (x: number) => "₱" + x.toLocaleString("en-PH"), out: Part[] = [];
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const details = f.cuisines.length || f.stayTypes.length || f.jobTypes.length;
  if (f.kind !== "all" && !details) out.push({ key: "kind", text: cap(kinds[f.kind].many), without: { kind: "all", who: "", furnished: false, setup: "" } });
  const list = (k: "cuisines" | "stayTypes" | "jobTypes") => f[k].forEach((v) => out.push({ key: k + v, text: v, without: { [k]: f[k].filter((x) => x !== v) } }));
  list("cuisines"); list("stayTypes"); list("jobTypes");
  if (f.q) out.push({ key: "q", text: `"${f.q}"`, without: { q: "" } });
  if (f.min != null) out.push({ key: "min", text: `From ${n(f.min)}`, without: { min: null } });
  if (f.max != null) out.push({ key: "max", text: `Up to ${n(f.max)}`, without: { max: null } });
  if (f.area) out.push({ key: "area", text: f.area.type === "circle" ? (f.area.label === "You" ? "Near you" : `Near ${f.area.label}`) : f.area.type === "shape" ? "The area you drew" : "What the map shows", without: { area: null } });
  if (f.who) out.push({ key: "who", text: `For ${f.who}`, without: { who: "" } });
  if (f.furnished) out.push({ key: "furnished", text: "Furnished", without: { furnished: false } });
  if (f.setup) out.push({ key: "setup", text: f.setup, without: { setup: "" } });
  if (f.rating) out.push({ key: "rating", text: `${f.rating} stars and up`, without: { rating: 0 } });
  if (f.verified) out.push({ key: "verified", text: "Verified people", without: { verified: false } });
  if (f.sort !== "match") out.push({ key: "sort", text: { price_asc: "Cheapest first", price_desc: "Highest first", rating: "Best rated first", distance: "Nearest first", newest: "Newest first", match: "" }[f.sort], without: { sort: "match" } });
  return out;
}
