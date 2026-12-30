// Dapi's ears. Chrome, Edge and Safari can turn speech into text. They send the sound to Google, Microsoft or Apple for it, and it is free.
// It only listens after you press the button, and stops by itself when you finish your sentence.
export type Ears = { stop: () => void };
const make = () => (typeof window === "undefined" ? undefined : ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition));
export const canListen = () => !!make();

export function listen(lang: "en" | "bis", on: { words: (text: string) => void; end: (text: string) => void; fail: (why: "blocked" | "silent" | "offline") => void }): Ears {
  // No browser knows Bisaya yet. The Filipino ears understand most of it, and lib/ask.ts forgives the rest.
  const r = new (make())(); r.lang = lang === "bis" ? "fil-PH" : "en-PH"; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
  let heard = "", over = false; const finish = (f: () => void) => { if (!over) { over = true; f(); } };
  r.onresult = (e: any) => { heard = Array.from(e.results as ArrayLike<any>).map((x: any) => x[0].transcript).join(" ").trim(); on.words(heard); };
  r.onerror = (e: any) => { if (e.error === "aborted") return finish(() => {}); finish(() => on.fail(/not-allowed|service|audio-capture/.test(e.error) ? "blocked" : e.error === "no-speech" ? "silent" : "offline")); };
  r.onend = () => finish(() => (heard ? on.end(heard) : on.fail("silent")));
  r.start();
  return { stop: () => { over = true; try { r.abort(); } catch {} } };
}
