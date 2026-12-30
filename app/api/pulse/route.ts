import { fingerprint, tooMany, visitorIp } from "@/lib/auth";
import { query } from "@/lib/db";
import { validId } from "@/lib/listings";

// "Someone opened this" or "someone is going there". One person counts once an hour for each place,
// so refreshing a page does not make it popular.
export async function POST(req: Request) {
  const { id, what } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !validId(id) || (what !== "opens" && what !== "trips")) return new Response(null, { status: 400 });
  const ip = await visitorIp();
  if ((await tooMany(`pulse:${ip}`, 200, 60)) || (await tooMany(`pulse:${fingerprint(ip + what + id)}`, 1, 60))) return new Response(null, { status: 204 });
  await query(`insert into pulse (listing_id, ${what}) select id, 1 from listings where id = $1 and status = 'active'
    on conflict (listing_id, day) do update set ${what} = pulse.${what} + 1`, [id]);
  return new Response(null, { status: 204 });
}
