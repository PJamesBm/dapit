import { tooMany, visitorIp } from "@/lib/auth";
import { inCebu } from "@/lib/cebu.mjs";
import { addPerson, changeMeet, cleanHour, newSecret, readMeet, removePerson, vote } from "@/lib/meet";
import { goings, wants } from "@/lib/meetTypes";

type Way = { params: Promise<{ code: string }> };
const gone = () => Response.json({ error: "This Tagbo is not there anymore. Links work for three days." }, { status: 404 });
// The secret travels in a header, so it never ends up in an address. It is what makes a starting point yours.
const secretOf = (req: Request) => (req.headers.get("x-tagbo") ?? "").slice(0, 40);

export async function GET(req: Request, { params }: Way) {
  const m = await readMeet((await params).code, secretOf(req)); return m ? Response.json(m, { headers: { "Cache-Control": "no-store" } }) : gone();
}
export async function POST(req: Request, { params }: Way) {
  const { code } = await params, b = await req.json().catch(() => ({})); let secret = secretOf(req);
  if (await tooMany(`tagbo:${await visitorIp()}`, 80, 10)) return Response.json({ error: "Too many changes in a few minutes. Take a short break." }, { status: 429 });
  const before = await readMeet(code, secret); if (!before) return gone();
  try {
    if (b.join) {
      const p = b.join; if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || !inCebu(p.lng, p.lat)) return Response.json({ error: "Choose a starting place in Cebu." }, { status: 400 });
      secret ||= newSecret();
      await addPerson(code, { lat: p.lat, lng: p.lng, name: String(p.name ?? "").replace(/[<>\n]/g, " ").trim().slice(0, 24) || "Friend", place: String(p.place ?? "").replace(/[<>\n]/g, " ").trim().slice(0, 60) || "Chosen spot", going: goings.some((g) => g.id === p.going) ? p.going : "jeep" }, secret);
    } else if (!before.people.some((p) => p.mine)) return Response.json({ error: "Add where you start first." }, { status: 403 });
    else if (typeof b.leave === "string") { if (/^[0-9a-f-]{36}$/i.test(b.leave)) await removePerson(code, b.leave, secret); }
    else if ("vote" in b) await vote(code, secret, typeof b.vote === "string" && before.places.some((p) => p.id === b.vote) ? b.vote : null);
    else if (b.want in wants) await changeMeet(code, b.want, cleanHour(b.hour));
  } catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
  return Response.json({ meet: await readMeet(code, secret), secret });
}
