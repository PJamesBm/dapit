import "server-only";
import { query } from "./db";

// What people see on the road right now. No names are kept, and every report disappears by itself.
export type Report = { id: string; kind: RoadKind; lat: number; lng: number; yes: number; minutes: number };
export type RoadKind = "traffic" | "flood" | "crash" | "closed" | "works";
export const lasts: Record<RoadKind, number> = { traffic: 40, flood: 180, crash: 60, closed: 360, works: 1440 }; // minutes
export const isRoadKind = (k: unknown): k is RoadKind => typeof k === "string" && k in lasts;

export async function reportsIn([w, s, e, n]: [number, number, number, number]): Promise<Report[]> {
  return (await query<any>("select id, kind, lat, lng, yes, extract(epoch from now() - created_at)::float8 / 60 as minutes from road_reports where expires_at > now() and no <= yes and lng between $1::float8 and $3::float8 and lat between $2::float8 and $4::float8 order by yes desc, created_at desc limit 200", [w, s, e, n])).map((r) => ({ ...r, minutes: Math.round(r.minutes) }));
}
/** The same thing at the same corner counts as "me too", and lives longer. */
export async function addReport(kind: RoadKind, lat: number, lng: number) {
  const near = await query<{ id: string }>("update road_reports set yes = yes + 1, expires_at = greatest(expires_at, now() + make_interval(mins => $4::int)) where id = (select id from road_reports where kind = $1 and expires_at > now() and abs(lat - $2::float8) < 0.0014 and abs(lng - $3::float8) < 0.0014 order by created_at desc limit 1) returning id", [kind, lat, lng, lasts[kind]]);
  if (near[0]) return near[0].id;
  const r = await query<{ id: string }>("insert into road_reports (kind, lat, lng, expires_at) values ($1,$2,$3, now() + make_interval(mins => $4::int)) returning id", [kind, lat, lng, lasts[kind]]);
  await query("delete from road_reports where expires_at < now() - interval '1 day'");
  return r[0].id;
}
export const voteReport = (id: string, still: boolean) => query(still ? "update road_reports set yes = yes + 1 where id = $1" : "update road_reports set no = no + 1 where id = $1", [id]);
