"use client";
import { useEffect, useState } from "react";
import { Cloud, CloudLightning, CloudRain, Moon, Sun } from "lucide-react";
import { busyness, words } from "@/lib/traffic";

type Now = { temp: number | null; sky: "clear" | "cloud" | "rain" | "storm" | null; rainAt: number | null; busy: number; words: string; live: boolean; rise: number; set: number };
export const clock = (t: number) => new Date(t).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
export const level = (b: number) => (b > 0.85 ? 2 : b > 0.5 ? 1 : 0);

// "Karon" is Bisaya for now. One small button that says how Cebu is at this moment.
export function Karon({ onLive }: { onLive?: (live: boolean) => void }) {
  const [n, setN] = useState<Now | null>(null), [open, setOpen] = useState(false);
  useEffect(() => { let on = true; const look = () => { if (!document.hidden) fetch("/api/now").then((r) => r.json()).then((d) => { if (on) { setN(d); onLive?.(d.live); } }).catch(() => {}); }; look(); const t = setInterval(look, 10 * 60_000); return () => { on = false; clearInterval(t); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!n) return null;
  const now = Date.now(), dark = now < n.rise || now > n.set, Sky = n.sky === "storm" ? CloudLightning : n.sky === "rain" ? CloudRain : n.sky === "cloud" ? Cloud : dark ? Moon : Sun, soon = n.rainAt && n.rainAt - now < 6 * 3600_000;
  const start = Math.floor(now / 3600_000) * 3600_000, hours = Array.from({ length: 18 }, (_, i) => start + i * 3600_000), calm = hours.slice(1, 12).find((h) => busyness(h) < n.busy - 0.25);
  return (
    <div className="karon">
      <button type="button" aria-expanded={open} aria-label="Cebu right now" onClick={() => setOpen(!open)}>{n.temp != null && <span><Sky size={18} aria-hidden />{n.temp}°</span>}<span><i className={`lights l${level(n.busy)}`} /><em>{n.words}</em></span></button>
      {open && (
        <div className="karoncard">
          <h2>Cebu right now</h2>
          {n.temp != null && <p>{soon ? (n.rainAt! - now < 600_000 ? "It is raining, or about to." : `Rain is expected around ${clock(n.rainAt!)}. Bring an umbrella.`) : "No rain expected in the next six hours."} {now < n.rise ? `The sun rises at ${clock(n.rise)}.` : now < n.set ? `The sun sets at ${clock(n.set)}.` : ""}</p>}
          <div className="hours" aria-hidden>{hours.map((h, i) => <i key={h} className={`l${level(busyness(h))}${i ? "" : " is"}`} style={{ height: `${8 + busyness(h) * 92}%` }} />)}</div>
          <div className="hourrow"><span>Now</span><span>{clock(hours[6])}</span><span>{clock(hours[12])}</span><span>{clock(hours[17])}</span></div>
          <p>{words(busyness(now))} at this hour.{calm ? ` It usually calms down around ${clock(calm)}.` : ""}</p>
          <small>{n.live ? "Orange and red lines on the map are live traffic from TomTom." : "This is how busy the roads usually are, not live traffic."}{n.temp != null && <> Weather by <a href="https://api.met.no" target="_blank" rel="noreferrer">MET Norway</a>.</>}</small>
        </div>
      )}
    </div>
  );
}
