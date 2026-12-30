// Dapi's voice. A small program that runs beside the app on your own computer or server, and turns sentences into speech.
//
// The voice is Kokoro, a free and open speech model (Apache 2.0, 92 MB). It is downloaded once, from GitHub, into data/voice/.
// It runs apart from the website, so thinking about a sentence never slows the site down.
// Try it by hand:  node scripts/voice.mjs "Turn left right after the Jollibee."
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { once } from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sounds } from "./sounds.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), folder = path.join(here, "..", "data", "voice"), file = path.join(folder, "kokoro-v1.0.int8.onnx");
const model = { url: process.env.VOICE_MODEL_URL ?? "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx", size: 92361271, sha: "6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb" };
const alphabet = {";": 1, ":": 2, ",": 3, ".": 4, "!": 5, "?": 6, "—": 9, "…": 10, "\"": 11, "(": 12, ")": 13, "“": 14, "”": 15, " ": 16, "̃": 17, "ʣ": 18, "ʥ": 19, "ʦ": 20, "ʨ": 21, "ᵝ": 22, "ꭧ": 23, "A": 24, "I": 25, "O": 31, "Q": 33, "S": 35, "T": 36, "W": 39, "Y": 41, "ᵊ": 42, "a": 43, "b": 44, "c": 45, "d": 46, "e": 47, "f": 48, "h": 50, "i": 51, "j": 52, "k": 53, "l": 54, "m": 55, "n": 56, "o": 57, "p": 58, "q": 59, "r": 60, "s": 61, "t": 62, "u": 63, "v": 64, "w": 65, "x": 66, "y": 67, "z": 68, "ɑ": 69, "ɐ": 70, "ɒ": 71, "æ": 72, "β": 75, "ɔ": 76, "ɕ": 77, "ç": 78, "ɖ": 80, "ð": 81, "ʤ": 82, "ə": 83, "ɚ": 85, "ɛ": 86, "ɜ": 87, "ɟ": 90, "ɡ": 92, "ɥ": 99, "ɨ": 101, "ɪ": 102, "ʝ": 103, "ɯ": 110, "ɰ": 111, "ŋ": 112, "ɳ": 113, "ɲ": 114, "ɴ": 115, "ø": 116, "ɸ": 118, "θ": 119, "œ": 120, "ɹ": 123, "ɾ": 125, "ɻ": 126, "ʁ": 128, "ɽ": 129, "ʂ": 130, "ʃ": 131, "ʈ": 132, "ʧ": 133, "ʊ": 135, "ʋ": 136, "ʌ": 138, "ɣ": 139, "ɤ": 140, "χ": 142, "ʎ": 143, "ʒ": 147, "ʔ": 148, "ˈ": 156, "ˌ": 157, "ː": 158, "ʰ": 162, "ʲ": 164, "↓": 169, "→": 171, "↗": 172, "↘": 173, "ᵻ": 177};
const tell = (m) => { if (process.send) process.send(m); else if (m.done != null) process.stdout.write(`\rDownloading the voice: ${Math.round(m.done * 100)}%  `); };

/* ---- 1. Get the model, once. A download that stops halfway continues where it was. ---- */
async function download() {
  if (existsSync(file) && (await stat(file)).size === model.size) return;
  await mkdir(folder, { recursive: true });
  const part = file + ".part";
  for (let go = 1; ; go++) {
    try {
      let have = existsSync(part) ? (await stat(part)).size : 0;
      if (have < model.size) {
        const res = await fetch(model.url, { headers: have ? { Range: `bytes=${have}-` } : {}, signal: AbortSignal.timeout(20 * 60_000) });
        if (!res.ok) throw new Error(`The download answered ${res.status}`);
        if (res.status !== 206) have = 0;
        const out = createWriteStream(part, { flags: have ? "a" : "w" }); let last = 0;
        for await (const piece of res.body) { if (!out.write(piece)) await once(out, "drain"); have += piece.length; if (Date.now() - last > 400) { last = Date.now(); tell({ done: have / model.size }); } }
        out.end(); await once(out, "finish");
      }
      // The fingerprint proves that the file is complete and is really this model.
      const hash = createHash("sha256"); for await (const piece of createReadStream(part)) hash.update(piece);
      if (hash.digest("hex") !== model.sha) { await unlink(part); throw new Error("The file arrived damaged"); }
      return rename(part, file);
    } catch (e) { if (go >= 5) throw e; await new Promise((r) => setTimeout(r, 1500 * go)); }
  }
}

/* ---- 2. Speak ---- */
let ort, session; const people = new Map();
// "her-en" and the others are blends of several voices, so nobody else's app sounds exactly like Dapi.
async function person(who, lang) {
  const key = `${who === "him" ? "him" : "her"}-${lang === "bis" ? "bis" : "en"}`;
  if (!people.has(key)) { const b = await readFile(path.join(here, "voices", key + ".bin")); people.set(key, Float32Array.from(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), (x) => x / 8192)); }
  return people.get(key);
}
async function speak({ text, lang, who }) {
  const ids = [...(await sounds(text, lang))].map((c) => alphabet[c]).filter((x) => x != null).slice(0, 500), style = await person(who, lang), n = ids.length;
  const r = await session.run({ tokens: new ort.Tensor("int64", BigInt64Array.from([0, ...ids, 0], BigInt), [1, n + 2]), style: new ort.Tensor("float32", style.slice(n * 256, n * 256 + 256), [1, 256]), speed: new ort.Tensor("float32", [lang === "bis" ? 0.97 : 1.03], [1]) });
  return wav(r[session.outputNames[0]].data);
}
// Cuts the silence at both ends, and packs the sound as a WAV file.
function wav(a) {
  let from = 0, to = a.length; while (from < to && Math.abs(a[from]) < 0.008) from++; while (to > from && Math.abs(a[to - 1]) < 0.008) to--;
  from = Math.max(0, from - 900); to = Math.min(a.length, to + 2600);
  const n = to - from, b = Buffer.alloc(44 + n * 2); let top = 0.01; for (let i = from; i < to; i++) top = Math.max(top, Math.abs(a[i]));
  const loud = Math.min(3, 0.9 / top);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, a[from + i] * loud)) * 32767), 44 + i * 2);
  return b;
}

/* ---- 3. Take orders. A question you just asked goes before the sentences for later turns. ---- */
const line = []; let working = false, idle;
async function work() {
  if (working || !session) return;
  working = true;
  for (let job; (job = line.shift());) { try { process.send({ id: job.id, sound: await speak(job) }); } catch (e) { process.send({ id: job.id, error: e.message }); } }
  working = false; rest();
}
// Nobody drove for ten minutes? Then this closes and gives the memory back. It starts again by itself.
function rest() { clearTimeout(idle); idle = setTimeout(() => process.exit(0), 10 * 60_000); }

async function main() {
  await download();
  ort = await import("onnxruntime-node"); ort = ort.default ?? ort;
  session = await ort.InferenceSession.create(file, { graphOptimizationLevel: "all" });
  if (!process.send) {
    const text = process.argv.slice(2).join(" ") || "Hi, I'm Dapi. Where are we going?", lang = /\b(sa|nga|ta|liko|diretso)\b/i.test(text) ? "bis" : "en";
    await writeFile("dapi.wav", await speak({ text, lang, who: process.env.WHO ?? "her" })); console.log("\nSaved as dapi.wav"); process.exit(0);
  }
  tell({ ready: true }); rest(); work();
}
process.on("message", (job) => { 
  if (job.now) line.unshift(job); else line.push(job);
  // Sentences for turns you already passed are not worth making.
  while (line.length > 8) { const old = line.splice(line.findIndex((j) => !j.now), 1)[0]; process.send({ id: old.id, error: "Not needed anymore" }); if (!line.some((j) => !j.now)) break; }
  work();
});
process.on("disconnect", () => process.exit(0)); // the website stopped, so this stops too
main().catch((e) => { tell({ error: e.message }); console.error("Dapi's voice:", e.message); setTimeout(() => process.exit(1), 200); });
