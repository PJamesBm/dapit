import "server-only";
import { query } from "./db";

export async function chatsOf(me: string) {
  const rows = await query(`select c.id, c.last_at, u.name, u.username, u.avatar, u.verified_as, l.title, m.body, m.sender_id,
      (m.sender_id <> $1 and m.created_at > case when c.starter_id = $1 then c.starter_read_at else c.other_read_at end) as unread
    from conversations c
    join users u on u.id = case when c.starter_id = $1 then c.other_id else c.starter_id end
    left join listings l on l.id = c.listing_id
    left join lateral (select * from messages where conversation_id = c.id order by id desc limit 1) m on true
    where (c.starter_id = $1 or c.other_id = $1) and (m.id is not null or c.starter_id = $1)
    order by c.last_at desc limit 100`, [me]);
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, avatar: r.avatar as string | null, verified: !!r.verified_as, about: r.title as string | null, last: r.body ? (r.sender_id === me ? "You: " : "") + r.body : "No messages yet", at: new Date(r.last_at).toISOString(), unread: !!r.unread }));
}
