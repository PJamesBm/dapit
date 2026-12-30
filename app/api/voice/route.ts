import { tooMany, visitorIp } from "@/lib/auth";
import { signed, speak, voiceState } from "@/lib/voice";

// Is Dapi's own voice ready? The first time, this starts its download.
export const dynamic = "force-dynamic";
export const GET = () => Response.json(voiceState(), { headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const { say, sig, lang, who, now } = await req.json().catch(() => ({}));
  if (typeof say !== "string" || typeof sig !== "string" || say.length > 400 || !signed(say, sig)) return new Response("Not available", { status: 404 });
  if (await tooMany(`voice:${await visitorIp()}`, 300, 60)) return new Response("Slow down", { status: 429 });
  try {
    const clip = await speak(say, lang === "bis" ? "bis" : "en", who === "him" ? "him" : "her", now === true);
    return new Response(new Uint8Array(clip.bytes), { headers: { "Content-Type": clip.mime, "Cache-Control": "private, max-age=86400" } });
  } catch (e) {
    console.error("Voice failed:", (e as Error).message);
    return new Response("Voice failed", { status: 502 });
  }
}
