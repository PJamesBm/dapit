import { isKind, kinds, type Kind } from "./kinds";

// The part of the map to search in. null means everywhere.
export type AreaFilter =
  | { type: "circle"; lat: number; lng: number; km: number; label: string; secret?: boolean }
  | { type: "shape"; points: [number, number][] }
  | { type: "view"; box: [number, number, number, number] } // west, south, east, north
  | null;

export type Sort = "match" | "price_asc" | "price_desc" | "rating" | "distance" | "newest";

export type Filters = {
  kind: "all" | Kind;
  q: string;
  min: number | null;
  max: number | null;
  cuisines: string[];
  stayTypes: string[];
  who: string;
  furnished: boolean;
  jobTypes: string[];
  setup: string;
  rating: number;
  verified: boolean;
  sort: Sort;
  area: AreaFilter;
};

export const noFilters: Filters = {
  kind: "all", q: "", min: null, max: null, cuisines: [], stayTypes: [], who: "", furnished: false,
  jobTypes: [], setup: "", rating: 0, verified: false, sort: "match", area: null,
};

const sorts: Sort[] = ["match", "price_asc", "price_desc", "rating", "distance", "newest"];
const five = (n: number) => n.toFixed(5);

// Filters live in the page address, so a search can be bookmarked or sent to a friend.
// A circle around one of your own places is "secret": it is left out of the address,
// so sending the link does not tell people where you live.
export function toParams(f: Filters, forSharing = false) {
  const p = new URLSearchParams();
  if (f.kind !== "all") p.set("kind", f.kind);
  if (f.q) p.set("q", f.q);
  if (f.min != null) p.set("min", String(f.min));
  if (f.max != null) p.set("max", String(f.max));
  if (f.cuisines.length) p.set("cuisine", f.cuisines.join(","));
  if (f.stayTypes.length) p.set("stay", f.stayTypes.join(","));
  if (f.who) p.set("who", f.who);
  if (f.furnished) p.set("furnished", "1");
  if (f.jobTypes.length) p.set("job", f.jobTypes.join(","));
  if (f.setup) p.set("setup", f.setup);
  if (f.rating) p.set("rating", String(f.rating));
  if (f.verified) p.set("verified", "1");
  if (f.sort !== "match") p.set("sort", f.sort);
  if (f.area?.type === "circle" && !(forSharing && f.area.secret)) {
    p.set("near", `${five(f.area.lat)},${five(f.area.lng)},${f.area.km}`);
    p.set("place", f.area.label);
  }
  if (f.area?.type === "shape") p.set("shape", f.area.points.map(([x, y]) => `${five(x)},${five(y)}`).join(";"));
  if (f.area?.type === "view") p.set("box", f.area.box.map(five).join(","));
  return p;
}

const numbers = (s: string | null) => (s ?? "").split(",").map(Number);
const list = (s: string | null) => (s ? s.split(",").filter(Boolean).slice(0, 20) : []);
const amount = (s: string | null) => { const n = Number(s); return s && Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 1e8) : null; };
const onEarth = (lng: number, lat: number) => Math.abs(lng) <= 180 && Math.abs(lat) <= 90;

export function fromParams(p: URLSearchParams): Filters {
  let area: AreaFilter = null;
  const [lat, lng, km] = numbers(p.get("near"));
  const box = numbers(p.get("box"));
  const shape = (p.get("shape") ?? "").split(";").slice(0, 60).map((s) => numbers(s) as [number, number]);
  if (p.get("near") && onEarth(lng, lat) && km > 0) {
    area = { type: "circle", lat, lng, km: Math.min(km, 50), label: (p.get("place") ?? "Chosen spot").slice(0, 80) };
  } else if (shape.length >= 3 && shape.every(([x, y]) => onEarth(x, y))) area = { type: "shape", points: shape };
  else if (box.length === 4 && onEarth(box[0], box[1]) && onEarth(box[2], box[3])) area = { type: "view", box: box as [number, number, number, number] };

  const kind = p.get("kind");
  const sort = p.get("sort") as Sort;
  return {
    kind: isKind(kind) ? kind : "all",
    q: (p.get("q") ?? "").slice(0, 80),
    min: amount(p.get("min")), max: amount(p.get("max")),
    cuisines: list(p.get("cuisine")), stayTypes: list(p.get("stay")), who: p.get("who") ?? "",
    furnished: p.get("furnished") === "1", jobTypes: list(p.get("job")), setup: p.get("setup") ?? "",
    rating: Math.min(5, amount(p.get("rating")) ?? 0), verified: p.get("verified") === "1",
    sort: sorts.includes(sort) ? sort : "match", area,
  };
}

// A short name for a search, used by alerts: "Dorm, under ₱4,000, near School".
export function describe(f: Filters) {
  const what = [...f.stayTypes, ...f.cuisines, ...f.jobTypes];
  const n = (x: number) => "₱" + x.toLocaleString("en-PH");
  const price = f.min != null && f.max != null ? `${n(f.min)} to ${n(f.max)}` : f.max != null ? `under ${n(f.max)}` : f.min != null ? `from ${n(f.min)}` : "";
  const where = f.area?.type === "circle" ? `within ${f.area.km} km of ${f.area.label === "You" ? "where I was" : f.area.label}` : f.area ? "in the area I chose" : "";
  return [what.length ? what.join(" or ") : f.kind === "all" ? "Anything new" : kinds[f.kind].many[0].toUpperCase() + kinds[f.kind].many.slice(1), f.q && `with "${f.q}"`, f.who && `for ${f.who}`, price, where, f.verified && "verified only"].filter(Boolean).join(", ");
}
