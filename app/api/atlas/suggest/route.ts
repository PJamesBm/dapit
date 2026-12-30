import { findPlaces, plain, syncGone } from "@/lib/atlas";
import { getMe } from "@/lib/auth";
import { noFilters } from "@/lib/filters";
import { searchListings } from "@/lib/listings";
import { everywhere } from "@/lib/site";
// What drops down while you type.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams, q = (p.get("q") ?? "").slice(0, 80), [lat, lng] = (p.get("at") ?? "").split(",").map(Number);
  if (plain(q).length < 2) return Response.json({ listings: [], spots: [], areas: [] });
  await syncGone();
  const r = findPlaces(q, { near: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null, limit: 6 }), want = plain(q);
  const areas = everywhere.filter((a) => plain(a.name).startsWith(want)).slice(0, 2).map((a) => ({ name: a.name, city: a.city, lat: a.lat, lng: a.lng }));
  // What people posted with these words in the title comes first.
  const posted = (await searchListings({ ...noFilters, q }, await getMe())).listings.filter((l) => want.split(" ").every((w) => ` ${plain(l.title)}`.includes(` ${w}`))).slice(0, 3).map((l) => ({ id: l.id, title: l.title, kind: l.kind, what: l.source === "atlas" ? l.attrs.extra?.type : undefined, area: l.area.split(",")[0], lat: l.lat, lng: l.lng, rough: l.approx }));
  const twice = new Set(posted.map((l) => plain(l.title)));
  return Response.json({ listings: posted, spots: r.rows.filter((s) => !twice.has(plain(s.name))), areas, about: r.about }, { headers: { "Cache-Control": "private, max-age=60" } });
}
