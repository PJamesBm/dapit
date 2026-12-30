import { getMe } from "@/lib/auth";
import { one } from "@/lib/db";

export async function GET() {
  const me = await getMe();
  if (!me) return Response.json({ n: 0, notices: 0 });
  const r = await one<{ n: number; notices: number }>(`select
    (select count(distinct c.id) from conversations c join messages m on m.conversation_id = c.id
      where (c.starter_id = $1 or c.other_id = $1) and m.sender_id <> $1
        and m.created_at > case when c.starter_id = $1 then c.starter_read_at else c.other_read_at end)::int as n,
    (select count(*) from notices where user_id = $1 and read_at is null)::int as notices`, [me.id]);
  return Response.json({ n: r?.n ?? 0, notices: r?.notices ?? 0 });
}
