"use client";
import { useState } from "react";
import { clock } from "./Karon";
import type { Trip } from "@/lib/nav";

export const lasting = (s: number) => { const n = Math.max(1, Math.round(s / 60)); return n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ""}`; };

// When should you leave? Every bar is the same trip, started half an hour later.
export function Leave({ trip }: { trip: Trip }) {
  const all = trip.leave.slice(0, 17), [at, setAt] = useState(0);
  if (all.length < 4) return null;
  const top = Math.max(...all.map((x) => x.seconds)), low = Math.min(...all.map((x) => x.seconds)), now = all[0].seconds, x = all[at] ?? all[0];
  // Worth waiting for: the first time that wins back most of what can be won.
  const better = all.slice(1, 13).find((y) => now - y.seconds > Math.max(240, now * 0.1) && y.seconds <= low + (now - low) * 0.35);
  if (top - low < 120) return null;
  return (
    <section className="leave" aria-label="When to leave">
      <p>{better ? <>Leave at <b>{clock(better.at)}</b> and save <b>{lasting(now - better.seconds)}</b>.</> : now <= low + 60 ? <><b>Now is a good time.</b> Later it takes longer.</> : <>Leaving later does not help much today.</>}</p>
      <div className="bars" onPointerLeave={() => setAt(0)}>{all.map((y, i) => <button key={y.at} type="button" aria-label={`${clock(y.at)}: ${lasting(y.seconds)}`} aria-pressed={i === at} className={y === better ? "best" : ""} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)}><i style={{ height: `${22 + ((y.seconds - low) / (top - low)) * 78}%` }} /></button>)}</div>
      <small>{at ? `Leave at ${clock(x.at)}: ${lasting(x.seconds)}, there by ${clock(x.at + x.seconds * 1000)}` : `Leave now: ${lasting(now)}, there by ${clock(x.at + now * 1000)}`}</small>
    </section>
  );
}
