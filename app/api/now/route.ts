import { hasLive } from "@/lib/live";
import { sunTimes } from "@/lib/sky";
import { busyness, words } from "@/lib/traffic";
import { weatherAt } from "@/lib/weather";

// Cebu right now: the weather, the sun, and how busy the roads usually are at this hour.
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const [lat, lng] = (new URL(req.url).searchParams.get("at") ?? "10.31,123.9").split(",").map(Number), ok = Number.isFinite(lat) && Number.isFinite(lng) && lat > 9 && lat < 12 && lng > 123 && lng < 125;
  const hours = await weatherAt(ok ? lat : 10.31, ok ? lng : 123.9), now = Date.now(), b = busyness(now), sun = sunTimes(now), wet = hours.find((h) => h.at + 3600_000 > now && h.rain >= 0.5);
  return Response.json({ temp: hours.find((h) => h.at + 3600_000 > now)?.temp ?? null, sky: hours.find((h) => h.at + 3600_000 > now)?.sky ?? null, rainAt: wet ? Math.max(now, wet.at) : null, busy: b, words: words(b), live: hasLive, ...sun }, { headers: { "Cache-Control": "public, max-age=120" } });
}
