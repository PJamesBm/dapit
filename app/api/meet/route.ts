import { tooMany, visitorIp } from "@/lib/auth";
import { atlasState, syncGone } from "@/lib/atlas";
import { inCebu } from "@/lib/cebu.mjs";
import { addPerson, cleanHour, createMeet, findMiddle, newSecret } from "@/lib/meet";
import { goings, wants, type Going, type Want } from "@/lib/meetTypes";

const person = (p: any) => (p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && inCebu(p.lng, p.lat) ? { lat: p.lat as number, lng: p.lng as number, going: (goings.some((g) => g.id === p.going) ? p.going : "jeep") as Going, name: String(p.name ?? "").replace(/[<>\n]/g, " ").trim().slice(0, 24) || "Friend", place: String(p.place ?? "").replace(/[<>\n]/g, " ").trim().slice(0, 60) || "Chosen spot" } : null);

// Finds the fair places. With "share", it also makes a link that friends can open.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({})), people = (Array.isArray(b.people) ? b.people.slice(0, 8) : []).map(person).filter((p: any) => !!p) as NonNullable<ReturnType<typeof person>>[], want: Want = b.want in wants ? b.want : "food", hour = cleanHour(b.hour), ip = await visitorIp();
  if (!atlasState().ready) return Response.json({ error: "Dapit is still getting its list of places. Try again in a few minutes." }, { status: 503 });
  await syncGone();
  if (b.share) {
    if (!people.length) return Response.json({ error: "Add where you start first." }, { status: 400 });
    if (await tooMany(`meet:${ip}`, 12, 60)) return Response.json({ error: "That is a lot of links. Try again in a while." }, { status: 429 });
    const code = await createMeet(want, hour), secret = newSecret(); for (const p of people) await addPerson(code, p, secret);
    return Response.json({ code, secret });
  }
  if (people.length < 2) return Response.json({ error: "Tagbo needs two people or more, all in Cebu." }, { status: 400 });
  if (await tooMany(`middle:${ip}`, 60, 10)) return Response.json({ error: "Too many tries in a few minutes. Take a short break." }, { status: 429 });
  return Response.json({ places: await findMiddle(people, want, hour) }, { headers: { "Cache-Control": "no-store" } });
}
