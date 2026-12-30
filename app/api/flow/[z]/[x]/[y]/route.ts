import { flowUrl, hasLive } from "@/lib/live";
// Live traffic pictures for the map. They pass through here so your TomTom key stays secret.
export async function GET(_: Request, { params }: { params: Promise<{ z: string; x: string; y: string }> }) {
  const p = await params;
  if (!hasLive || ![p.z, p.x, p.y].every((v) => /^\d{1,7}$/.test(v)) || +p.z < 9 || +p.z > 16) return new Response(null, { status: 404 });
  const r = await fetch(flowUrl(p.z, p.x, p.y), { signal: AbortSignal.timeout(6000) }).catch(() => null);
  return r?.ok ? new Response(await r.arrayBuffer(), { headers: { "Content-Type": "application/x-protobuf", "Cache-Control": "public, max-age=90" } }) : new Response(null, { status: 204 });
}
