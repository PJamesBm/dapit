import "server-only";
import { query } from "./db";
import type { Note } from "./types";

// A note fades out when three more people say "not anymore" than "still true".
const visible = "n.status = 'active' and n.no - n.yes < 3 and u.status = 'active'";
const shape = (r: any, me?: string): Note => ({ id: r.id, kind: r.kind, body: r.body, lat: r.lat, lng: r.lng, yes: r.yes, no: r.no, mine: r.author_id === me, myVote: r.my_vote ?? null, createdAt: new Date(r.created_at).toISOString() });

export async function notesIn([w, s, e, n]: [number, number, number, number], me?: string) {
  const rows = await query(`select n.*, v.still_true as my_vote from notes n join users u on u.id = n.author_id
    left join note_votes v on v.note_id = n.id and v.user_id = $5::uuid
    where ${visible} and n.lat between $1::float8 and $2::float8 and n.lng between $3::float8 and $4::float8 order by n.yes desc, n.created_at desc limit 200`, [s, n, w, e, me ?? null]);
  return rows.map((r) => shape(r, me));
}
export function notesNear(lat: number, lng: number, km: number, me?: string) {
  const dLat = km / 110.574, dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180));
  return notesIn([lng - dLng, lat - dLat, lng + dLng, lat + dLat], me);
}
