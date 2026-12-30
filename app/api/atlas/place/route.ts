import { nearestTo, spotById } from "@/lib/atlas";
import { getMe } from "@/lib/auth";
import { one } from "@/lib/db";
import { getListing } from "@/lib/listings";
// One place by its id, or what is around a point someone pressed.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams, id = (p.get("id") ?? "").slice(0, 20);
  if (id) {
    const spot = spotById(id);
    if (!spot) return Response.json({ error: "This place is not on the list anymore." }, { status: 404 });
    const row = await one<{ id: string }>("select id from listings where source_ref = $1", [`atlas:${id}`]);
    return Response.json({ spot, listing: row ? await getListing(row.id, await getMe()) : null }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const [lat, lng] = (p.get("at") ?? "").split(",").map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return Response.json({ error: "No place was given." }, { status: 400 });
  return Response.json({ near: nearestTo({ lat, lng }) });
}
