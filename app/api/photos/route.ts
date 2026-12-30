import { getMe, tooMany } from "@/lib/auth";
import { one } from "@/lib/db";

// The first bytes of a file show what it really is, whatever its name says.
function kindOf(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const s = (from: number) => String.fromCharCode(...b.slice(from, from + 4));
  if (s(0) === "RIFF" && s(8) === "WEBP") return "image/webp";
  return null;
}
const MAX = 1_500_000;

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return Response.json({ error: "Sign in to add photos." }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return Response.json({ error: "That photo is too large." }, { status: 413 });
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > MAX) return Response.json({ error: "That photo is too large." }, { status: 413 });
  const mime = kindOf(bytes);
  if (!mime) return Response.json({ error: "Use a JPG, PNG or WebP photo." }, { status: 415 });
  if (await tooMany(`photo:${me.id}`, 60, 60)) return Response.json({ error: "Too many photos in an hour. Try again later." }, { status: 429 });
  const row = await one<{ id: string }>("insert into photos (user_id, mime, bytes) values ($1,$2,$3) returning id", [me.id, mime, Buffer.from(bytes)]);
  return Response.json({ id: row!.id });
}
