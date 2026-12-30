import "server-only";
import { one, query } from "./db";
import { trustOf } from "./trust";

const personSql = `select u.id, u.username, u.name, u.role, u.status, u.avatar, u.cover, u.headline, u.bio, u.city, u.hometown, u.school, u.workplace,
  u.verified_as, u.created_at,
  (select avg(rating) from reviews r where r.subject_id = u.id)::float8 as rating_avg,
  (select count(*) from reviews r where r.subject_id = u.id)::int as rating_count,
  (select count(*) from reports r left join listings l on l.id = r.listing_id left join notes n on n.id = r.note_id where r.status = 'upheld' and coalesce(r.subject_id, l.owner_id, n.author_id) = u.id)::int as upheld
  from users u`;

function withTrust(u: any) {
  return {
    id: u.id as string, username: u.username as string, name: u.name as string, status: u.status as string, avatar: u.avatar as string | null, cover: u.cover as string | null,
    headline: u.headline as string, bio: u.bio as string, city: u.city as string, hometown: u.hometown as string, school: u.school as string, workplace: u.workplace as string,
    verifiedAs: u.verified_as as string | null, createdAt: new Date(u.created_at).toISOString(), ratingAvg: u.rating_avg as number | null, ratingCount: u.rating_count as number,
    trust: trustOf({ verified: !!u.verified_as, createdAt: u.created_at, ratingAvg: u.rating_avg, ratingCount: u.rating_count, hasPhoto: !!u.avatar, hasBio: !!u.bio, upheldReports: u.upheld }),
  };
}
export type Person = ReturnType<typeof withTrust>;

export async function personByUsername(username: string) {
  const u = await one(`${personSql} where u.username = $1 and u.status <> 'deleted'`, [username.toLowerCase()]);
  return u ? withTrust(u) : null;
}
export async function personById(id: string) {
  const u = await one(`${personSql} where u.id = $1`, [id]);
  return u ? withTrust(u) : null;
}
export const eventsOf = (id: string) =>
  query<{ id: string; type: string; detail: string; created_at: string }>("select id::text, type, detail, created_at from events where user_id = $1 order by id desc limit 50", [id]);
export const addEvent = (userId: string, type: string, detail = "") =>
  query("insert into events (user_id, type, detail) values ($1,$2,$3)", [userId, type, detail]);
