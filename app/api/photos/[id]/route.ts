import { one } from "@/lib/db";
import { validId } from "@/lib/listings";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = validId(id) ? await one("select mime, bytes from photos where id = $1", [id]) : null;
  if (!p) return new Response("Not found", { status: 404 });
  // A photo never changes under the same id, so browsers may keep it.
  return new Response(new Uint8Array(p.bytes), { headers: { "Content-Type": p.mime, "Cache-Control": "public, max-age=31536000, immutable" } });
}
