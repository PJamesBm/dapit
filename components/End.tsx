"use client";
import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { GroupIcon, isEat, whereIs } from "./SpotCard";
import { KindIcon } from "./ui";
import type { Point } from "@/lib/geo";
import { kinds, type Kind } from "@/lib/kinds";
import { everywhere as areas } from "@/lib/site";
import type { Place, Spot as Known } from "@/lib/types";

export type Spot = Point & { id?: string; name: string; rough?: boolean; me?: boolean };

export const whereAmI = () => new Promise<Spot>((ok, no) => {
  if (!navigator.geolocation) return no(new Error("This browser cannot share your location. Choose a starting place instead."));
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, name: "My location", me: true }),
    (e) => no(new Error(e.code === 1 ? "Location is turned off for this site. Allow it in your browser, or choose a starting place." : "Your location could not be found. Try outside, or choose a starting place.")), { enableHighAccuracy: true, timeout: 12_000, maximumAge: 5000 });
});
/** Looks up a street or barangay by name. */
export async function findStreet(text: string): Promise<Spot> {
  const r = await fetch("/api/geocode?q=" + encodeURIComponent(text)).then((x) => x.json()).catch(() => ({ error: "Address search is not answering right now." })), hit = r.results?.[0];
  if (!hit) throw new Error(r.error ?? `No place called "${text}" was found.`);
  return { lat: hit.lat, lng: hit.lng, name: hit.name.split(",")[0] };
}

// The box where you choose a place: type any place in Cebu, an area, your own saved places, or where you are.
export function End({ which, label, spot, places, onChoose, onFind, onSpot, hint }: { which: string; label: string; spot: Spot | null; places: Place[]; hint?: string; onChoose: (w: any, v: string) => void; onFind: (w: any, t: string) => void; onSpot: (s: Spot) => void }) {
  const [text, setText] = useState(""), [open, setOpen] = useState(false), [hints, setHints] = useState<Known[]>([]), [posted, setPosted] = useState<{ id: string; title: string; area: string; what?: string; kind: Kind; lat: number; lng: number; rough: boolean }[]>([]);
  // Every place in Cebu, while you type.
  useEffect(() => {
    if (text.trim().length < 2) { setHints([]); setPosted([]); return; }
    let old = false;
    const t = setTimeout(() => fetch("/api/atlas/suggest?q=" + encodeURIComponent(text)).then((r) => r.json()).then((d) => { if (!old) { setHints(d.spots ?? []); setPosted(d.listings ?? []); } }).catch(() => {}), 130);
    return () => { old = true; clearTimeout(t); };
  }, [text]);
  const go = (l: (typeof posted)[number]) => { setOpen(false); setText(""); onSpot({ id: l.id, lat: l.lat, lng: l.lng, name: l.title, rough: l.rough }); };
  const take = (s: Known) => { setOpen(false); setText(""); onSpot({ lat: s.lat, lng: s.lng, name: s.name }); };
  const pick = (v: string) => { setOpen(false); setText(""); onChoose(which, v); };
  return (
    <div className="end" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <span className={`dotmark ${which}`} aria-hidden>{which === "to" && <MapPin size={20} />}</span>
      <form onSubmit={(e) => { e.preventDefault(); if (posted[0]) go(posted[0]); else if (hints[0]) take(hints[0]); else if (text.trim().length > 2) { setOpen(false); onFind(which, text.trim()); setText(""); } }}>
        <input id={`go-${which}`} aria-label={label} autoComplete="off" value={open ? text : spot?.name ?? ""} placeholder={open && spot ? spot.name : hint ?? (which === "from" ? "Choose where you start" : "Type a place")} onFocus={() => setOpen(true)} onChange={(e) => setText(e.target.value)} maxLength={80} />
      </form>
      {open && (
        <div className="choices">
          {posted.map((l) => <button type="button" key={l.id} className="known" onClick={() => go(l)}><span className="disc eats"><KindIcon kind={l.kind} size={17} /></span><span><b>{l.title}</b><small>{[l.what ?? kinds[l.kind].one, l.area].join(", ")}</small></span></button>)}
          {hints.map((s) => <button type="button" key={s.id} className="known" onClick={() => take(s)}><span className={isEat(s) ? "disc eats" : "disc"}><GroupIcon group={s.group} size={17} /></span><span><b>{s.name}</b><small>{[s.type, whereIs(s)].filter(Boolean).join(", ")}</small></span></button>)}
          {!text && <><button type="button" onClick={() => pick("me")}>My location</button><button type="button" onClick={() => pick("tap")}>Choose on the map</button></>}
          {places.filter((p) => p.label.toLowerCase().startsWith(text.toLowerCase())).map((p) => <button type="button" key={p.id} onClick={() => pick(p.id)}>{p.label}</button>)}
          {text.trim().length > 2 && <button type="button" onClick={() => { setOpen(false); onFind(which, text.trim()); setText(""); }}>Search streets and barangays for &quot;{text.trim()}&quot;</button>}
          {areas.filter((a) => a.name.toLowerCase().startsWith(text.toLowerCase())).slice(0, text ? 2 : 6).map((a) => <button type="button" key={a.name} onClick={() => pick(a.name)}>{a.name}</button>)}
        </div>
      )}
    </div>
  );
}
