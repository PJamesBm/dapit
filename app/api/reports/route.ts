import { tooMany, visitorIp } from "@/lib/auth";
import { inCebu } from "@/lib/cebu.mjs";
import { validId } from "@/lib/listings";
import { addReport, isRoadKind, reportsIn, voteReport } from "@/lib/reports";

export async function GET(req: Request) {
  const box = (new URL(req.url).searchParams.get("box") ?? "").split(",").map(Number);
  if (box.length !== 4 || !box.every(Number.isFinite)) return Response.json({ reports: [] }, { status: 400 });
  return Response.json({ reports: await reportsIn(box as [number, number, number, number]) }, { headers: { "Cache-Control": "no-store" } });
}
// One tap from the road. Nobody signs in while driving, so a limit per connection keeps jokers out, and others can say "it is gone".
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({})), ip = await visitorIp();
  if (await tooMany(`road:${ip}`, 12, 60)) return Response.json({ error: "That is a lot of reports. Try again in a while." }, { status: 429 });
  if (typeof b.id === "string" && validId(b.id)) {
    if (await tooMany(`roadvote:${ip}:${b.id}`, 1, 120)) return Response.json({ ok: true });
    await voteReport(b.id, b.still === true); return Response.json({ ok: true });
  }
  if (!isRoadKind(b.kind) || !Number.isFinite(b.lat) || !Number.isFinite(b.lng) || !inCebu(b.lng, b.lat)) return Response.json({ error: "Reports work on roads in Cebu." }, { status: 400 });
  return Response.json({ id: await addReport(b.kind, b.lat, b.lng) });
}
