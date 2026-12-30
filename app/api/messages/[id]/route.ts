import { getMe, tooMany } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { isBlocked, validId } from "@/lib/listings";

type Ctx = { params: Promise<{ id: string }> };
// Finds the chat only if the person asking is one of the two people in it.
async function open(ctx: Ctx) {
  const { id } = await ctx.params;
  const me = await getMe();
  if (!me || !validId(id)) return null;
  const c = await one("select * from conversations where id = $1 and (starter_id = $2 or other_id = $2)", [id, me.id]);
  return c ? { me, c, other: c.starter_id === me.id ? c.other_id : c.starter_id, mine: c.starter_id === me.id ? "starter" : "other" } : null;
}
const no = () => Response.json({ error: "This chat is not available." }, { status: 404 });

// New messages since the last one the browser has. The browser asks every few seconds.
export async function GET(req: Request, ctx: Ctx) {
  const chat = await open(ctx);
  if (!chat) return no();
  const after = Math.max(0, Math.floor(Number(new URL(req.url).searchParams.get("after")) || 0));
  const messages = await query(`select id::text, sender_id = $2 as mine, body, created_at as at from
    (select * from messages where conversation_id = $1 and id > $3::bigint order by id desc limit 200) m order by m.id`, [chat.c.id, chat.me.id, after]);
  if (messages.length || !after) await query(`update conversations set ${chat.mine}_read_at = now() where id = $1`, [chat.c.id]);
  return Response.json({ messages }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request, ctx: Ctx) {
  const chat = await open(ctx);
  if (!chat) return no();
  const body = String((await req.json().catch(() => ({}))).body ?? "").trim();
  if (!body || body.length > 2000) return Response.json({ error: "Write 1 to 2,000 characters." }, { status: 400 });
  if (await isBlocked(chat.me.id, chat.other)) return Response.json({ error: "You cannot message this person." }, { status: 403 });
  if (!(await one("select 1 from users where id = $1 and status = 'active'", [chat.other]))) return Response.json({ error: "This account is no longer active." }, { status: 403 });
  if (await tooMany(`message:${chat.me.id}`, 40, 1)) return Response.json({ error: "Slow down a little, then send again." }, { status: 429 });
  const [m] = await query("insert into messages (conversation_id, sender_id, body) values ($1,$2,$3) returning id::text, body, created_at as at", [chat.c.id, chat.me.id, body]);
  await query(`update conversations set last_at = now(), ${chat.mine}_read_at = now() where id = $1`, [chat.c.id]);
  return Response.json({ message: { ...m, mine: true } });
}
