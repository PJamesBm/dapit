// Dapi's mouth. This runs in the browser.
// First choice: Dapi's own voice from our server. Otherwise: the best voice this device has.
type Line = { say: string; sig?: string };
type Clip = { url: Promise<string>; ready: boolean };

export class Speaker {
  muted = false;
  ai = false;
  lang: "en" | "bis" = "en";
  who: "her" | "him" = "her";
  onTalk: (talking: boolean) => void = () => {};
  private audio: HTMLAudioElement | null = null;
  private clips = new Map<string, Clip>();
  private turn = 0;
  private timer = 0;

  // Phones only allow sound after a tap, so this must be called from a button.
  unlock() {
    this.audio ??= new Audio();
    this.audio.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
    this.audio.play().catch(() => {});
    if ("speechSynthesis" in window) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); }
  }
  // Make the next sentences early, so they are ready on time, even when the signal drops.
  prepare(lines: Line[]) { if (this.ai && !this.muted) lines.forEach((l) => l && this.clip(l)?.url.catch(() => {})); }
  private fetch(l: Line, now: boolean) {
    return fetch("/api/voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ say: l.say, sig: l.sig, lang: this.lang, who: this.who, now }) }).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return URL.createObjectURL(await r.blob()); });
  }
  private clip(l: Line, now = false) {
    if (!l.sig) return null;
    const id = `${this.who}${this.lang}${l.say}`, old = this.clips.get(id);
    if (old && (old.ready || !now)) return old;
    const c: Clip = { url: this.fetch(l, now), ready: false };
    c.url.then(() => { c.ready = true; }, () => { if (this.clips.get(id) === c) this.clips.delete(id); });
    this.clips.set(id, c);
    return c;
  }

  async say(l: Line) {
    const turn = ++this.turn;
    this.hush();
    if (this.muted) return;
    const talk = (ms: number) => { this.onTalk(true); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.done(turn), ms); };
    const long = 900 + l.say.length * 72; // about how long the sentence takes, in case the browser never says "finished"
    if (this.ai && this.audio && l.sig) {
      try {
        talk(8000);
        const url = await Promise.race([this.clip(l, true)!.url, new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 6500))]);
        if (turn !== this.turn) return;
        this.audio.src = url;
        this.audio.onended = () => this.done(turn);
        await this.audio.play();
        return talk(long * 1.7);
      } catch { if (turn !== this.turn) return; } // too slow or offline: use the device voice instead
    }
    if (!("speechSynthesis" in window)) return talk(long);
    const u = new SpeechSynthesisUtterance(l.say), v = pickVoice(this.lang, this.who);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = this.lang === "bis" ? "fil-PH" : "en-PH";
    u.onend = () => this.done(turn);
    speechSynthesis.speak(u);
    talk(long * 1.4);
  }
  private done(turn: number) { if (turn === this.turn) { clearTimeout(this.timer); this.onTalk(false); } }
  private hush() { clearTimeout(this.timer); this.audio?.pause(); if ("speechSynthesis" in window) speechSynthesis.cancel(); this.onTalk(false); }
  stop() { this.turn++; this.hush(); }
  mute(on: boolean) { this.muted = on; if (on) this.stop(); }
}

// Devices have many voices. "Natural" and "Online" ones are the AI-made ones, and Philippine ones say our street names best.
export function pickVoice(lang: "en" | "bis", who: "her" | "him" = "her") {
  const man = /\b(male|man|angelo|james|guy|andrew|brian|christopher|eric|roger|steffan|david|mark|ryan|daniel)\b/i;
  const score = (v: SpeechSynthesisVoice) => {
    const tag = v.lang.replace("_", "-").toLowerCase(), local = /^(fil|tl|ceb)/.test(tag);
    if (!local && !tag.startsWith("en")) return -1;
    return (lang === "bis" ? (local ? 100 : tag === "en-ph" ? 60 : 0) : tag === "en-ph" ? 50 : local ? 5 : 20) + (/natural|neural|online|premium|enhanced/i.test(v.name) ? 40 : 0) + (/google|siri/i.test(v.name) ? 12 : 0) + (/^en-(us|gb|au)/.test(tag) ? 3 : 0) + (man.test(v.name) === (who === "him") ? 8 : 0);
  };
  return speechSynthesis.getVoices().map((v) => ({ v, s: score(v) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s)[0]?.v ?? null;
}
