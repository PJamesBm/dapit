import "server-only";
import { one, query } from "./db";
import type { Filters } from "./filters";
import { ago } from "./format";
import { kmBetween } from "./geo";
import { kindList, type Kind } from "./kinds";
import { personalize } from "./match";
import { emptyPrefs, type Fair, type Listing, type Me, type Place, type Shelf } from "./types";

// Only columns the public may see. The exact spot (lat, lng) is left out on purpose.
const columns = `l.id, l.owner_id, l.kind, l.title, l.description, l.area, l.address, l.pub_lat, l.pub_lng, l.approx,
  l.price_min, l.price_max, l.price_unit, l.attrs, l.photos, l.status, l.source, l.rating_avg, l.rating_count, l.created_at, l.updated_at,
  u.username, u.name as owner_name, u.avatar, u.verified_as,
  (select count(*) from reports r where r.listing_id = l.id and r.status = 'open')::int as open_reports`;

function shape(r: any, saved = false): Listing {
  return {
    id: r.id, kind: r.kind, title: r.title, description: r.description, area: r.area,
    address: r.approx ? "" : r.address, lat: r.pub_lat, lng: r.pub_lng, approx: r.approx,
    priceMin: r.price_min, priceMax: r.price_max, priceUnit: r.price_unit, attrs: r.attrs, status: r.status, source: r.source,
    ratingAvg: r.rating_avg, ratingCount: r.rating_count,
    underReview: r.open_reports >= 3, // three different people reported it
    createdAt: new Date(r.created_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString(),
    photos: r.photos ?? [],
    owner: r.owner_id ? { id: r.owner_id, username: r.username, name: r.owner_name, avatar: r.avatar, verified: !!r.verified_as } : null,
    saved,
  };
}

export const placesOf = (userId: string) => query<Place>("select id, kind, label, lat, lng from places where user_id = $1 order by created_at", [userId]);

const LIMIT = 300;

/* Fair price: compare a room with similar ones within 3 km. */
const groupOf: Record<string, string> = { Dorm: "shared", Bedspace: "shared", Room: "private", Studio: "studio", Apartment: "home", House: "home" };
type Rent = { id: string; type: string; price: number; lat: number; lng: number };
export async function allRents() {
  return query<Rent>(`select l.id, l.attrs->>'stayType' as type, l.price_min as price, l.pub_lat as lat, l.pub_lng as lng
    from listings l join users u on u.id = l.owner_id where l.kind = 'stay' and l.status = 'active' and u.status = 'active' and l.price_min > 0 limit 5000`);
}
export function fairPrice(l: Listing, rents: Rent[]): Fair | null {
  if (l.kind !== "stay" || !l.priceMin) return null;
  const like = rents.filter((r) => r.id !== l.id && groupOf[r.type] === groupOf[l.attrs.stayType ?? ""] && kmBetween(r, l) <= 3).map((r) => r.price).sort((a, b) => a - b);
  if (like.length < 4) return null; // too few to be fair
  const mid = like.length >> 1, typical = Math.round(like.length % 2 ? like[mid] : (like[mid - 1] + like[mid]) / 2);
  const part = l.priceMin / typical;
  return { typical, count: like.length, tone: part < 0.55 ? "low" : part < 0.9 ? "good" : part <= 1.2 ? "normal" : "high" };
}

// Events leave the map by themselves the day after they happen.
const upcoming = "(l.kind <> 'event' or coalesce(l.attrs->'extra'->>'when', '9999') >= to_char(now() at time zone 'Asia/Manila', 'YYYY-MM-DD'))";

export async function searchListings(f: Filters, me: Pick<Me, "id" | "prefs"> | null, onlyId?: string) {
  const params: unknown[] = [];
  const $ = (value: unknown) => `$${params.push(value)}`; // adds a value and returns its number
  const where = ["l.status = 'active'", "(u.id is null or u.status = 'active')"];

  if (onlyId) where.push(`l.id = ${$(onlyId)}::uuid`); // used by alerts: does this one listing fit the search?
  if (f.kind !== "all") where.push(`l.kind = ${$(f.kind)}`);
  where.push(upcoming);
  if (f.q) {
    // Every word must be somewhere in the listing, in any order.
    for (const word of f.q.trim().split(/\s+/).slice(0, 8)) {
      const like = $("%" + word.replace(/[\\%_]/g, "\\$&") + "%");
      where.push(`(l.title ilike ${like} or l.description ilike ${like} or l.area ilike ${like} or l.address ilike ${like} or l.attrs::text ilike ${like})`);
    }
  }
  if (f.min != null) where.push(`l.price_sort >= ${$(f.min)}::int`);
  if (f.max != null) where.push(`l.price_sort <= ${$(f.max)}::int`);
  if (f.kind === "eat" && f.cuisines.length) where.push(`l.attrs->'cuisines' ?| ${$(f.cuisines)}::text[]`);
  if (f.kind === "stay") {
    if (f.stayTypes.length) where.push(`l.attrs->>'stayType' = any(${$(f.stayTypes)}::text[])`);
    if (f.who) where.push(`coalesce(l.attrs->>'who', 'anyone') in ('anyone', ${$(f.who)}::text)`);
    if (f.furnished) where.push(`l.attrs->>'furnished' = 'true'`);
  }
  if (f.kind === "work") {
    if (f.jobTypes.length) where.push(`l.attrs->>'jobType' = any(${$(f.jobTypes)}::text[])`);
    if (f.setup) where.push(`l.attrs->>'setup' = ${$(f.setup)}::text`);
  }
  if (f.rating) where.push(`l.rating_avg >= ${$(f.rating)}::float8`);
  if (f.verified) where.push("u.verified_as is not null");
  if (me) where.push(`not exists (select 1 from blocks b where (b.blocker_id = ${$(me.id)}::uuid and b.blocked_id = l.owner_id) or (b.blocked_id = ${$(me.id)}::uuid and b.blocker_id = l.owner_id))`);

  const a = f.area;
  if (a?.type === "circle") {
    // First a quick square check (uses the index), then the exact circle.
    const dLat = a.km / 110.574, dLng = a.km / (111.32 * Math.cos((a.lat * Math.PI) / 180));
    where.push(`l.pub_lat between ${$(a.lat - dLat)}::float8 and ${$(a.lat + dLat)}::float8 and l.pub_lng between ${$(a.lng - dLng)}::float8 and ${$(a.lng + dLng)}::float8`);
    const lat = $(a.lat), lng = $(a.lng);
    where.push(`2 * 6371 * asin(sqrt(least(1, power(sin(radians(l.pub_lat - ${lat}::float8) / 2), 2) + cos(radians(${lat}::float8)) * cos(radians(l.pub_lat)) * power(sin(radians(l.pub_lng - ${lng}::float8) / 2), 2)))) <= ${$(a.km)}::float8`);
  }
  if (a?.type === "view") {
    const [w, s, e, n] = a.box;
    where.push(`l.pub_lat between ${$(s)}::float8 and ${$(n)}::float8 and l.pub_lng between ${$(w)}::float8 and ${$(e)}::float8`);
  }
  if (a?.type === "shape") where.push(`${$("(" + a.points.map(([x, y]) => `(${x},${y})`).join(",") + ")")}::text::polygon @> point(l.pub_lng, l.pub_lat)`);

  const order = {
    price_asc: "l.price_sort asc nulls last, l.id", price_desc: "l.price_sort desc nulls last, l.id",
    rating: "l.rating_avg desc nulls last, l.rating_count desc, l.id", newest: "l.created_at desc, l.id",
    match: "l.rating_count desc, l.created_at desc, l.id", distance: "l.created_at desc, l.id",
  }[f.sort];
  const from = `from listings l left join users u on u.id = l.owner_id where ${where.join(" and ")}`;
  const rows = await query(`select ${columns}, count(*) over ()::int as total ${from} order by ${order} limit ${LIMIT}`, params);

  const rents = rows.some((r) => r.kind === "stay") ? await allRents() : [];
  const [places, saves] = me
    ? await Promise.all([placesOf(me.id), query<{ listing_id: string }>("select listing_id from saves where user_id = $1", [me.id])])
    : [[], []];
  const saved = new Set(saves.map((s) => s.listing_id));
  const center = a?.type === "circle" ? a : null;
  const listings = rows.map((r) => {
    const s = shape(r, saved.has(r.id)), l = { ...s, fair: fairPrice(s, rents) };
    return { ...l, km: center ? kmBetween(center, l) : null, ...personalize(l, places, me?.prefs ?? emptyPrefs) };
  });
  const far = (l: (typeof listings)[number]) => l.km ?? l.nearest?.km ?? Infinity;
  if (f.sort === "match") {
    listings.sort((x, y) => y.match.score - x.match.score);
    // With no kind chosen, take turns: the best of each kind, then the second best of each.
    if (f.kind === "all") {
      const turn = Object.fromEntries(kindList.map((k) => [k, 0])) as Record<Kind, number>;
      const place = new Map(listings.map((l) => [l.id, turn[l.kind]++]));
      listings.sort((x, y) => place.get(x.id)! - place.get(y.id)!);
    }
  }
  if (f.sort === "distance") listings.sort((x, y) => far(x) - far(y) || 0);
  return { listings, total: rows[0]?.total ?? 0 };
}

const isId = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
export const validId = isId;

export async function getListing(id: string, me: Me | null) {
  if (!isId(id)) return null;
  const r = await one(`select ${columns}, u.status as owner_status from listings l left join users u on u.id = l.owner_id where l.id = $1`, [id]);
  if (!r) return null;
  const mine = !!me && r.owner_id === me.id;
  const hidden = r.status === "paused" || r.status === "removed" || (r.owner_status && r.owner_status !== "active");
  if (hidden && !mine && me?.role !== "admin") return null;
  const saved = me ? !!(await one("select 1 from saves where user_id = $1 and listing_id = $2", [me.id, id])) : false;
  const l = shape(r, saved);
  return { ...l, fair: l.kind === "stay" ? fairPrice(l, await allRents()) : null, ...personalize(l, me ? await placesOf(me.id) : [], me?.prefs ?? emptyPrefs) };
}

export async function listingsOf(ownerId: string, all = false) {
  const rows = await query(`select ${columns} from listings l left join users u on u.id = l.owner_id
    where l.owner_id = $1 ${all ? "" : "and l.status = 'active'"} order by l.created_at desc limit 200`, [ownerId]);
  return rows.map((r) => shape(r));
}
export async function savedListings(me: Me) {
  const rows = await query(`select ${columns} from saves s join listings l on l.id = s.listing_id left join users u on u.id = l.owner_id
    where s.user_id = $1 and l.status in ('active','closed') and (u.id is null or u.status = 'active') order by s.created_at desc`, [me.id]);
  const places = await placesOf(me.id);
  return rows.map((r) => { const l = shape(r, true); return { ...l, ...personalize(l, places, me.prefs) }; });
}

export type Review = { id: string; rating: number; body: string; createdAt: string; authorId: string; username: string; name: string; avatar: string | null };
export async function reviewsFor(target: "listing" | "person", id: string): Promise<Review[]> {
  const rows = await query(`select r.*, u.username, u.name, u.avatar from reviews r join users u on u.id = r.author_id
    where r.${target === "listing" ? "listing_id" : "subject_id"} = $1 and u.status <> 'suspended' order by r.created_at desc limit 100`, [id]);
  return rows.map((r) => ({ id: r.id, rating: r.rating, body: r.body, createdAt: new Date(r.created_at).toISOString(), authorId: r.author_id, username: r.username, name: r.name, avatar: r.avatar }));
}

// Two people have "talked" when both of them sent at least one message.
export async function haveTalked(a: string, b: string) {
  return !!(await one(`select 1 from conversations c
    where ((c.starter_id = $1 and c.other_id = $2) or (c.starter_id = $2 and c.other_id = $1))
      and exists (select 1 from messages m where m.conversation_id = c.id and m.sender_id = $1)
      and exists (select 1 from messages m where m.conversation_id = c.id and m.sender_id = $2) limit 1`, [a, b]));
}
export async function isBlocked(a: string, b: string) {
  return !!(await one("select 1 from blocks where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)", [a, b]));
}

/* What the side panel shows before anyone asks for anything. People should meet a few good things, not a list of everything. */
export async function shelves(me: Me | null): Promise<Shelf[]> {
  const places = me ? await placesOf(me.id) : [];
  const saved = new Set(me ? (await query<{ listing_id: string }>("select listing_id from saves where user_id = $1", [me.id])).map((s) => s.listing_id) : []);
  const active = "l.status = 'active' and (u.id is null or u.status = 'active') and " + upcoming;
  const base = `select ${columns}, coalesce(s.n, 0)::int as saves_n, coalesce(p.trips, 0)::int as trips_n, coalesce(p.opens, 0)::int as opens_n
    from listings l left join users u on u.id = l.owner_id
    left join (select listing_id, count(*) n from saves group by 1) s on s.listing_id = l.id
    left join (select listing_id, sum(trips) trips, sum(opens) opens from pulse where day > current_date - 30 group by 1) p on p.listing_id = l.id where ${active}`;
  // Popular = trips and saves count most, then good reviews, then simply being looked at.
  const heat = "(coalesce(p.trips,0) * 3 + coalesce(s.n,0) * 3 + l.rating_count * greatest(coalesce(l.rating_avg,3) - 2.5, 0) + coalesce(p.opens,0) * 0.1)";
  const [hot, fresh, close] = await Promise.all([
    query(`${base} and l.kind <> 'work' order by ${heat} desc, (l.source = 'curated') desc, l.attrs->'extra'->>'rank', l.created_at desc, l.id limit 14`),
    query(`${base} and l.source in ('community','sample') order by l.created_at desc limit 14`),
    places.length ? query(`${base} and l.pub_lat between $1::float8 and $2::float8 and l.pub_lng between $3::float8 and $4::float8 limit 200`, [places[0].lat - 0.02, places[0].lat + 0.02, places[0].lng - 0.02, places[0].lng + 0.02]) : [],
  ]);
  const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);
  const make = (r: any): Listing => {
    const l = shape(r, saved.has(r.id));
    const why = r.trips_n > 1 ? `${r.trips_n} trips here this month` : r.saves_n > 1 ? `Saved by ${people(r.saves_n)}` : l.ratingCount && l.ratingAvg! >= 4 ? `${l.ratingAvg!.toFixed(1)} stars from ${people(l.ratingCount)}` : l.source === "curated" ? l.attrs.extra?.hook : undefined;
    return { ...l, ...personalize(l, places, me?.prefs ?? emptyPrefs), why };
  };
  const clean = (rows: any[]) => rows.map(make).filter((l) => !l.underReview);
  const near = clean(close).sort((a, b) => b.match!.score - a.match!.score).slice(0, 14).map((l) => ({ ...l, why: l.match!.reasons[0] ?? l.why }));
  return [
    { id: "hot", title: "Where people go", listings: clean(hot) },
    ...(near.length > 2 ? [{ id: "near", title: `Near ${places[0].label}`, listings: near }] : []),
    ...(fresh.length ? [{ id: "new", title: "Just posted", listings: clean(fresh).map((l) => ({ ...l, why: `Posted ${ago(l.createdAt)}` })) }] : []),
  ];
}

// Places from our own list link to the Wikipedia page their location came from.
export async function wikiLink(id: string) {
  const r = await one<{ source_ref: string }>("select source_ref from listings where id = $1", [id]);
  const page = r?.source_ref?.match(/^wiki:(\d+)$/)?.[1];
  return page ? `https://en.wikipedia.org/?curid=${page}` : null;
}
