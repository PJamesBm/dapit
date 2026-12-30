import { tooMany, visitorIp } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { box, inCebu } from "@/lib/cebu.mjs";
import { site } from "@/lib/site";

// Turns "University in Talamban" into a point on the map, using OpenStreetMap's free search.
// Their rule is one question per second for the whole app, so answers are kept and reused.
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 100);
  if (q.length < 3) return Response.json({ results: [] });
  const known = await one("select result from geocache where q = 'cebu:' || $1 and at > now() - interval '30 days'", [q]);
  if (known) return Response.json({ results: known.result });
  if (await tooMany(`geo:${await visitorIp()}`, 30, 10)) return Response.json({ results: [], error: "Too many searches. Wait a few minutes." }, { status: 429 });
  const busy = await one("select 1 from rate_hits where key = 'nominatim' and at > now() - interval '1 second'");
  if (busy) await new Promise((r) => setTimeout(r, 1100));
  await query("insert into rate_hits (key) values ('nominatim')");
  const url = "https://nominatim.openstreetmap.org/search?" + new URLSearchParams({ q, format: "jsonv2", limit: "8", countrycodes: "ph", bounded: "1", viewbox: `${box.west},${box.north},${box.east},${box.south}` });
  try {
    const res = await fetch(url, { headers: { "User-Agent": `${site.name}/0.1 (${process.env.CONTACT_EMAIL || "no contact set"})` }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const results = ((await res.json()) as any[]).map((r) => ({ name: String(r.display_name).split(", ").slice(0, 3).join(", "), lat: Number(r.lat), lng: Number(r.lon), type: String(r.addresstype || r.type || "place") })).filter((r) => inCebu(r.lng, r.lat));
    await query("insert into geocache (q, result) values ('cebu:' || $1,$2) on conflict (q) do update set result = $2, at = now()", [q, JSON.stringify(results)]);
    return Response.json({ results });
  } catch {
    return Response.json({ results: [], error: "Address search is not answering right now. Move the map instead." }, { status: 502 });
  }
}
