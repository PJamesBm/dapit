import "server-only";
import { browse, findPlaces, foodLike, isType, plain, syncGone, type Look } from "./atlas";
import { query } from "./db";
import { kmBetween, type Point } from "./geo";
import type { Filters } from "./filters";
import type { Kind } from "./kinds";
import type { Group } from "./placeTypes";
import type { Listing, Spot } from "./types";
import { understand } from "./understand";

// Which places from the atlas belong to a button on the map. Rooms, jobs and events only come from people.
const forKind: Partial<Record<Kind, Group[]>> = { eat: ["food", "cafe", "bar"], spot: ["sight", "nature", "church"], shop: ["mall", "shop"], service: ["office"] };

function insideOf(f: Filters): ((p: Point) => boolean) | undefined {
  const a = f.area;
  if (!a) return undefined;
  if (a.type === "circle") return (p) => kmBetween(a, p) <= a.km;
  if (a.type === "view") { const [w, s, e, n] = a.box; return (p) => p.lng >= w && p.lng <= e && p.lat >= s && p.lat <= n; }
  return ({ lng, lat }) => { let inside = false; const c = a.points; for (let i = 0, j = c.length - 1; i < c.length; j = i++) if (c[i][1] > lat !== c[j][1] > lat && lng < ((c[j][0] - c[i][0]) * (lat - c[i][1])) / (c[j][1] - c[i][1]) + c[i][0]) inside = !inside; return inside; };
}

export async function atlasFor(f: Filters, say: string, view: [number, number, number, number] | null, shown: Listing[]): Promise<{ spots: Spot[]; spotTotal: number; about?: string; lead?: boolean; instead?: boolean }> {
  // Nobody posted a room there yet? Then hotels, pensions and apartments nearby are better than an empty page.
  if (f.kind === "stay" && !shown.length) {
    await syncGone();
    const c = f.area?.type === "circle" ? { ...f.area, km: Math.max(f.area.km, 2) } : f.area, r = browse({ near: c?.type === "circle" ? c : null, inside: insideOf({ ...f, area: c }), view, types: /hotel|\binn\b|hostel|lodg|bed_and_breakfast|apartment|condominium/, limit: 30 });
    return { spots: r.rows, spotTotal: Math.min(r.total, 30), instead: r.rows.length > 0 };
  }
  // The atlas knows no prices, ratings or owners. When someone asks for those, it stays quiet instead of guessing.
  if (f.min != null || f.max != null || f.rating || f.verified || f.who || f.furnished || f.setup || f.jobTypes.length || f.stayTypes.length) return { spots: [], spotTotal: 0 };
  const a = f.area, at = view && { lat: (view[1] + view[3]) / 2, lng: (view[0] + view[2]) / 2 }, near = a?.type === "circle" ? a : a?.type === "view" ? { lat: (a.box[1] + a.box[3]) / 2, lng: (a.box[0] + a.box[2]) / 2 } : at;
  const inside = insideOf(f), groups = f.kind === "all" ? undefined : forKind[f.kind], o: Look = { near, inside, view, limit: 60 };
  const about = (say ? understand(say).about : f.q).replace(/\b(?:near me|nearby|duol nako)\b/gi, "").trim();
  const out = new Map<string, Spot>(); let total = 0, title: string | undefined;
  const add = (r: { rows: Spot[]; total: number; about?: string }) => { for (const s of r.rows) if (!out.has(s.id!)) out.set(s.id!, s); total = Math.max(total, r.total, out.size); title ??= r.about; };

  await syncGone();
  // 1. The whole sentence might be a name: "SM City Cebu", "University of San Carlos Talamban".
  const words = plain(say).split(" ").filter((w) => w.length > 1);
  if (say) { const r = findPlaces(say, { near: at ?? near, limit: 25 }); if (!r.about) { const best = r.rows.filter((s) => { const n = ` ${plain(`${s.name} ${s.town} ${s.address}`)} `; return words.filter((w) => n.includes(` ${w}`)).length >= Math.max(1, words.length * 0.8); }); add({ rows: best, total: best.length }); } }
  const byName = !!f.q || isType(about); // false for "food": that word only says which kind
  // 2. What the sentence is about, inside the area: "pharmacy" near Mabolo.
  if (about && byName && (f.kind === "all" || groups)) add(findPlaces(about, { ...o, groups: f.kind === "eat" ? groups : undefined }));
  // 3. Only a kind or an area: the nearest ones.
  if (groups && (!byName || f.cuisines.length)) add(browse({ ...o, groups: f.cuisines.length ? undefined : groups, types: foodLike(f.cuisines) }));
  if (f.kind === "all" && !about && a) add(browse(o));

  // Already on Dapit? Then the page people made wins, so nothing is shown twice.
  const mine = new Map(shown.map((l) => [plain(l.title), l]));
  let spots = [...out.values()].filter((s) => { const l = mine.get(plain(s.name)); return !l || kmBetween(l, s) > 0.4; }).slice(0, 60);
  const known = new Map((await query<{ id: string; source_ref: string }>("select id, source_ref from listings where source_ref = any($1::text[])", [spots.map((s) => `atlas:${s.id}`)])).map((r) => [r.source_ref.slice(6), r.id]));
  const visible = new Set(shown.map((l) => l.id));
  spots = spots.filter((s) => !visible.has(known.get(s.id!) ?? "")).map((s) => (known.has(s.id!) ? { ...s, listing: known.get(s.id!) } : s));
  // Someone who types "SM City Cebu" wants that place first, and after it the rooms and jobs that mention it.
  const all = (n: string) => words.length > 0 && words.every((w) => ` ${plain(n)}`.includes(` ${w}`));
  const lead = !title && !!spots[0] && (plain(spots[0].name) === words.join(" ") || (all(`${spots[0].name} ${spots[0].town}`) && !shown.some((l) => all(`${l.title} ${l.area}`))));
  return { spots, spotTotal: spots.length < 60 ? spots.length : total, about: title, lead };
}
