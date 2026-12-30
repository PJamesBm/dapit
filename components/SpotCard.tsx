"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Bookmark, Check, Copy, CornerUpRight, Globe, MapPin, MessageSquareText, Phone, Share2 } from "lucide-react";
import { openSpot, saveSpot } from "@/app/actions/social";
import type { Kind } from "@/lib/kinds";
import { groups } from "@/lib/placeTypes";
import type { Listing, Spot } from "@/lib/types";
import { ActionForm, Submit } from "./forms";
import { KindIcon, Rating } from "./ui";
import { distanceText } from "@/lib/format";

export const GroupIcon = ({ group, size = 20 }: { group: Spot["group"]; size?: number }) => <svg className="kindicon" viewBox="0 0 24 24" width={size} height={size} aria-hidden><path d={groups[group].icon} /></svg>;
export const whereIs = (s: Spot) => [s.address, s.town].filter((x, i, a) => x && !(i === 1 && a[0].toLowerCase().includes(x.toLowerCase()))).join(", ");
export const isEat = (s: Spot) => groups[s.group].kind === "eat";
export const waysTo = (s: Spot) => `/go?to=${s.lat.toFixed(6)},${s.lng.toFixed(6)}&name=${encodeURIComponent(s.name)}`;

// A row in the results, for a place nobody has posted about yet.
export function SpotRow({ s, km, onOpen }: { s: Spot; km?: number | null; onOpen: (s: Spot) => void }) {
  return (
    <li id={`row-${s.id}`} className="item spot">
      <div className="about">
        <h3><button type="button" onClick={() => onOpen(s)}>{s.name}</button></h3>
        <p className="quiet">{[s.type, km != null && distanceText(km)].filter(Boolean).join(", ")}</p>
        <p className="quiet">{whereIs(s)}</p>
      </div>
      <span className={isEat(s) ? "disc eats" : "disc"} aria-hidden><GroupIcon group={s.group} /></span>
    </li>
  );
}

/* Any place in Cebu, or any point you press on the map. */
export function SpotCard({ s, listing, signedIn, onBack, onAround }: { s: Spot; listing: Listing | null; signedIn: boolean; onBack: () => void; onAround: (kind: Kind) => void }) {
  const [copied, setCopied] = useState(""), [saved, setSaved] = useState(!!listing?.saved), router = useRouter();
  useEffect(() => { setSaved(!!listing?.saved); }, [listing]);
  useEffect(() => { if (copied) { const t = setTimeout(() => setCopied(""), 2000); return () => clearTimeout(t); } }, [copied]);
  const point = `${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}`, copy = async (what: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(what); } catch {} };
  async function share() {
    const url = `${location.origin}/?spot=${s.id ?? `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`}`;
    try { if (navigator.share) await navigator.share({ title: s.name, url }); else await copy("link", url); } catch {}
  }
  async function save() {
    if (!s.id) return;
    if (!signedIn) return router.push(`/login?next=${encodeURIComponent(`/?spot=${s.id}`)}`);
    setSaved(!saved); try { setSaved((await saveSpot(s.id)).saved); } catch { setSaved(saved); }
  }
  return (
    <article className="placecard spotcard">
      <button type="button" className="back" onClick={onBack}><ArrowLeft size={20} aria-hidden />Back</button>
      <div className="inside">
        <span className={isEat(s) ? "disc eats big" : "disc big"} aria-hidden>{s.id ? <GroupIcon group={s.group} size={28} /> : <MapPin size={28} />}</span>
        <div className="headpart"><h2>{s.name}</h2>{!!listing?.ratingCount && <p className="line"><Rating avg={listing.ratingAvg} count={listing.ratingCount} /></p>}<p className="quiet">{s.type}</p></div>
        <div className="acts">
          <Link className="act main" href={listing ? `/go?listing=${listing.id}` : waysTo(s)}><i><CornerUpRight size={20} aria-hidden /></i><span>Directions</span></Link>
          {s.phone && <a className="act" href={`tel:${s.phone.replace(/[^+\d]/g, "")}`}><i><Phone size={20} aria-hidden /></i><span>Call</span></a>}
          {s.id && <button type="button" className="act" aria-pressed={saved} onClick={save}><i><Bookmark size={20} fill={saved ? "currentColor" : "none"} aria-hidden /></i><span>{saved ? "Saved" : "Save"}</span></button>}
          <button type="button" className="act" onClick={share}><i>{copied === "link" ? <Check size={20} aria-hidden /> : <Share2 size={20} aria-hidden />}</i><span>{copied === "link" ? "Copied" : "Share"}</span></button>
        </div>
        <ul className="quickfacts">
          {(s.near || whereIs(s)) && <li><MapPin size={20} aria-hidden /><span>{s.near ? `Near ${s.near}` : whereIs(s)}</span></li>}
          {s.phone && <li><Phone size={20} aria-hidden /><a href={`tel:${s.phone.replace(/[^+\d]/g, "")}`}>{s.phone}</a></li>}
          {/^https?:\/\//.test(s.web) && <li><Globe size={20} aria-hidden /><a href={s.web} target="_blank" rel="noreferrer nofollow">{s.web.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "").slice(0, 44)}</a></li>}
          {!s.id && <li><Copy size={20} aria-hidden /><button type="button" className="link" onClick={() => copy("point", point)}>{copied === "point" ? "Copied" : point}</button></li>}
        </ul>
        <div className="aroundit"><h3>Around here</h3><div>{(["stay", "work", "eat"] as const).map((k) => <button key={k} type="button" onClick={() => onAround(k)}><KindIcon kind={k} size={22} />{{ stay: "Rooms", work: "Jobs", eat: "Food" }[k]}</button>)}</div></div>
        {s.id && (listing ? <Link className="btn ghost wide" href={`/listing/${listing.id}`}>Reviews and all details</Link>
          : <ActionForm action={openSpot}><input type="hidden" name="spot" value={s.id} /><Submit className="btn ghost wide"><MessageSquareText size={18} aria-hidden /> Write the first review</Submit></ActionForm>)}
        {s.id && <p className="quiet small">From the open Overture Maps list. It can be out of date, so call before a long trip.</p>}
      </div>
    </article>
  );
}
