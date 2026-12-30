import { tooMany, visitorIp } from "@/lib/auth";
import { kmBetween } from "@/lib/geo";
import { addLive } from "@/lib/live";
import { buildTrip, snap, type Lang } from "@/lib/nav";
import { reportsIn } from "@/lib/reports";
import { findRoute, placesAlong, soon } from "@/lib/route";
import { departures, drive, piecesOf, type Mode } from "@/lib/traffic";
import { sign, voiceState } from "@/lib/voice";
import { rainyAt, weatherAt } from "@/lib/weather";

const point = (p: any) => (p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? { lat: p.lat as number, lng: p.lng as number } : null);

// POST, not GET: where you are should not end up in web addresses and logs.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const from = point(b.from), to = point(b.to);
  const mode: Mode = ["car", "motor", "bike", "foot"].includes(b.mode) ? b.mode : "car", lang: Lang = b.lang === "bis" ? "bis" : "en";
  const name = String(b.name ?? "").replace(/[<>{}\n]/g, " ").trim().slice(0, 60) || "your place";
  if (!from || !to) return Response.json({ error: "Choose where you start and where you are going." }, { status: 400 });
  const km = kmBetween(from, to);
  if (km > 250) return Response.json({ error: "That is more than 250 km away. Choose something closer." }, { status: 400 });
  if (km < 0.015) return Response.json({ error: "You are already there." }, { status: 400 });
  if (await tooMany(`route:${await visitorIp()}`, 40, 10)) return Response.json({ error: "Too many routes in a few minutes. Take a short break." }, { status: 429 });
  try {
    const weather = weatherAt(from.lat, from.lng), route = await findRoute(from, to, mode);
    if (!route) return Response.json({ error: "No road goes there. Try another way of travel, or move the start." }, { status: 404 });
    const steps = route.legs.flatMap((l: any) => l.steps), line: [number, number][] = steps.flatMap((s: any) => s.geometry.coordinates);
    const lngs = line.map((p) => p[0]), lats = line.map((p) => p[1]), pieces = piecesOf(steps);
    const [{ pois, warnings }, near, live, hours] = await Promise.all([placesAlong(line), reportsIn([Math.min(...lngs) - 0.001, Math.min(...lats) - 0.001, Math.max(...lngs) + 0.001, Math.max(...lats) + 0.001]), mode === "foot" ? false : addLive(pieces, line), soon(weather, [], 1200)]);
    // Reports that are really on this road, and not on the one beside it.
    const road = near.map((r) => ({ ...r, ...snap(line, r) })).filter((r) => r.off < 40).map((r) => ({ id: r.id, kind: r.kind, at: r.along, lat: r.lat, lng: r.lng, yes: r.yes, minutes: r.minutes })).sort((x, y) => x.at - y.at);
    for (const r of road) if (r.kind !== "works") for (const p of pieces) if (p.to > r.at - 350 && p.from < r.at + 150) p.report = r.kind === "traffic" || r.kind === "crash" ? 0.3 : 0.2;
    const now = Date.now(), rain = rainyAt(hours), trip = buildTrip(route, mode, pois, [...warnings, ...road], { ...to, name }, lang), today = drive(pieces, now, mode, rain(now));
    Object.assign(trip, { seconds: today.seconds, levels: today.levels, road, leave: departures(pieces, now, mode, rain), empty: route.duration, live, rain: rain(now) });
    for (const c of trip.cues) c.sig = sign(c.say);
    const again = lang === "en" ? "That's okay, there's another way. Keep going." : "Okay ra na, naa pay laing agianan.";
    return Response.json({ trip, ai: voiceState().ai, again: { say: again, sig: sign(again) } }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("Route failed:", (e as Error).message);
    return Response.json({ error: "The directions service is not answering. It is free and sometimes busy, so try again in a minute." }, { status: 502 });
  }
}
