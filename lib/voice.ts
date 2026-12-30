import "server-only";
import { fork, type ChildProcess } from "node:child_process";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { one, query } from "./db";

/* Dapi's voice comes from one of these, the first one that works:
   1. ElevenLabs, if you put a key in .env.local. Paid, and works everywhere.
   2. Kokoro, a free voice that runs on this computer (scripts/voice.mjs). Not on Vercel: it is too big for it.
   3. The voices of the browser. Then this file has nothing to do. */
const key = process.env.ELEVENLABS_API_KEY, voice = process.env.ELEVENLABS_VOICE_ID;
const model = process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5";
const paid = !!(key && voice && /^[\w-]+$/.test(voice)), local = !paid && !process.env.VERCEL && process.env.VOICE !== "off";
export type Who = "her" | "him";

type Local = { child?: ChildProcess; ready: boolean; done?: number; error?: string; failedAt?: number; next: number; jobs: Map<number, { ok: (b: Uint8Array) => void; no: (e: Error) => void }>; clips: Map<string, Uint8Array>; making: Map<string, Promise<Uint8Array>>; secret: string };
const store = ((globalThis as any).__voice ??= { ready: false, next: 1, jobs: new Map(), clips: new Map(), making: new Map(), secret: randomBytes(32).toString("hex") }) as Local;

function start() {
  if (!local || store.child || Date.now() - (store.failedAt ?? 0) < 60_000) return;
  store.error = undefined;
  const script = path.join(/* turbopackIgnore: true */ process.cwd(), "scripts", "voice.mjs");
  const child = (store.child = fork(script, [], { serialization: "advanced", execArgv: [], stdio: ["ignore", "ignore", "inherit", "ipc"], env: { ...process.env, NODE_OPTIONS: "" } }));
  child.on("message", (m: any) => {
    if (m.ready) { store.ready = true; store.done = undefined; } else if (m.done != null) store.done = m.done;
    if (m.error && !m.id) { store.error = m.error; store.failedAt = Date.now(); }
    const job = store.jobs.get(m.id); store.jobs.delete(m.id);
    if (job) m.sound ? job.ok(m.sound) : job.no(new Error(m.error));
  });
  const over = () => { if (store.child !== child) return; store.child = undefined; store.ready = false; for (const j of store.jobs.values()) j.no(new Error("The voice stopped")); store.jobs.clear(); };
  child.on("exit", over); child.on("error", (e) => { store.error = e.message; store.failedAt = Date.now(); over(); });
}
/** What the browser should expect. Asking also starts the voice, and the first time it starts the download. */
export function voiceState() {
  if (paid) return { ai: true };
  if (!local) return { ai: false };
  start();
  return { ai: store.ready, done: store.done, error: store.error, voices: true };
}

// Every sentence we send to a phone carries a signature. The voice only reads signed sentences,
// so nobody can use your computer or your paid voice to say whatever they like.
export const sign = (text: string) => (paid || local ? createHmac("sha256", key ?? store.secret).update("dapi:" + text).digest("base64url") : undefined);
export function signed(text: string, sig: string) {
  const good = Buffer.from(sign(text) ?? ""), got = Buffer.from(sig);
  return good.length > 0 && good.length === got.length && timingSafeEqual(good, got);
}

export async function speak(text: string, lang: "en" | "bis", who: Who, now: boolean) {
  if (!paid) {
    const id = `${who}:${lang}:${text}`, old = store.clips.get(id);
    if (old) return { mime: "audio/wav", bytes: old };
    start();
    if (!store.child || (!store.ready && store.done != null)) throw new Error("The voice is not here yet");
    // The same sentence twice at once? The second one waits for the first, unless it is needed right now.
    const busy = store.making.get(id);
    if (busy && !now) return { mime: "audio/wav", bytes: await busy };
    const work = new Promise<Uint8Array>((ok, no) => {
      const n = store.next++, late = setTimeout(() => { store.jobs.delete(n); no(new Error("The voice took too long")); }, 40_000);
      store.jobs.set(n, { ok: (b) => { clearTimeout(late); ok(b); }, no: (e) => { clearTimeout(late); no(e); } });
      store.child!.send({ id: n, text, lang, who, now });
    });
    store.making.set(id, work);
    const bytes = await work.finally(() => store.making.delete(id));
    store.clips.set(id, bytes); if (store.clips.size > 300) store.clips.delete(store.clips.keys().next().value!);
    return { mime: "audio/wav", bytes };
  }
  const id = createHash("sha256").update(`${voice}:${model}:${text}`).digest("hex");
  const old = await one("update voice_clips set used_at = now() where id = $1 returning mime, bytes", [id]);
  if (old) return { mime: old.mime as string, bytes: new Uint8Array(old.bytes) };
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: "POST", signal: AbortSignal.timeout(12_000),
    headers: { "xi-api-key": key!, "Content-Type": "application/json" },
    body: JSON.stringify({ text, model_id: model }),
  });
  if (!res.ok) throw new Error(`ElevenLabs answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  await query("insert into voice_clips (id, mime, bytes) values ($1,'audio/mpeg',$2) on conflict (id) do nothing", [id, Buffer.from(bytes)]);
  await query("delete from voice_clips where used_at < now() - interval '60 days'");
  return { mime: "audio/mpeg", bytes };
}
