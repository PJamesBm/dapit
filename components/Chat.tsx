"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { SendHorizontal, ShieldAlert } from "lucide-react";
import { warningFor } from "@/lib/trust";
import type { Kind } from "@/lib/types";

type Message = { id: string; mine: boolean; body: string; at: string };
const starters: Partial<Record<Kind, string[]>> = {
  stay: ["Is this still available?", "Can I visit this week?", "What is included in the rent?"],
  work: ["Is this job still open?", "I would like to apply. What should I send?", "What is the schedule?"],
  eat: ["Do you take reservations?", "Are you open today?"],
};

export function Chat({ id, first, kind, canSend }: { id: string; first: Message[]; kind: Kind | null; canSend: boolean }) {
  const [list, setList] = useState(first), [text, setText] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const router = useRouter();
  const last = useRef(first.at(-1)?.id ?? "0"), end = useRef<HTMLDivElement>(null);
  const add = useCallback((more: Message[]) => {
    if (!more.length) return;
    setList((old) => { const have = new Set(old.map((m) => m.id)); return [...old, ...more.filter((m) => !have.has(m.id))].sort((a, b) => Number(a.id) - Number(b.id)); });
    router.refresh(); // updates the chat list on the left
  }, [router]);

  // Asking for a visit also posts a message. The page then sends a fresh list, so show it right away.
  useEffect(() => { setList((old) => { const have = new Set(old.map((m) => m.id)), more = first.filter((m) => !have.has(m.id)); return more.length ? [...old, ...more].sort((a, b) => Number(a.id) - Number(b.id)) : old; }); }, [first]);

  /* Ask for new messages every 3 seconds while this tab is open and visible. */
  useEffect(() => {
    let off = false;
    const look = async () => {
      if (document.hidden) return;
      const r = await fetch(`/api/messages/${id}?after=${last.current}`).then((x) => x.json()).catch(() => null);
      if (off || !r?.messages?.length) return;
      last.current = r.messages.at(-1).id;
      add(r.messages);
    };
    const t = setInterval(look, 3000);
    document.addEventListener("visibilitychange", look);
    return () => { off = true; clearInterval(t); document.removeEventListener("visibilitychange", look); };
  }, [id, add]);
  useEffect(() => { const log = end.current?.parentElement; log?.scrollTo(0, log.scrollHeight); }, [list.length]);

  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true); setError("");
    const r = await fetch(`/api/messages/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) }).then((x) => x.json()).catch(() => ({ error: "Not sent. Check your connection and try again." }));
    setBusy(false);
    if (r.error) return setError(r.error);
    setText(""); add([r.message]);
  }
  const warning = [...list].reverse().slice(0, 8).filter((m) => !m.mine).map((m) => warningFor(m.body)).find(Boolean) ?? warningFor(text);
  const day = (s: string) => new Date(s).toLocaleDateString("en-PH", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Manila" });
  return (
    <>
      <div className="log" role="log" aria-label="Messages">
        {!list.length && <p className="quiet center">Say hello. Keep the conversation here so there is a record if something goes wrong.</p>}
        {list.map((m, i) => (
          <div key={m.id} className="msg">
            {(i === 0 || day(m.at) !== day(list[i - 1].at)) && <p className="day">{day(m.at)}</p>}
            <div className={m.mine ? "bubble mine" : "bubble"}>{m.body}<time dateTime={m.at}>{new Date(m.at).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" })}</time></div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {warning && <p className="caution"><ShieldAlert size={18} aria-hidden /> {warning}</p>}
      {canSend ? (
        <div className="compose">
          {!list.length && kind && <div className="starters">{(starters[kind] ?? ["Hello! I found this on Dapit.", "Is this still available?"]).map((s) => <button key={s} type="button" className="chip" onClick={() => setText(s)}>{s}</button>)}</div>}
          <div className="row">
            <textarea id="message" aria-label="Write a message" rows={1} maxLength={2000} value={text} placeholder="Write a message" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
            <button type="button" className="btn" onClick={send} disabled={busy || !text.trim()} aria-label="Send"><SendHorizontal size={20} /></button>
          </div>
          {error && <p className="said bad" role="alert">{error}</p>}
        </div>
      ) : <p className="quiet center">You can no longer message each other.</p>}
    </>
  );
}
