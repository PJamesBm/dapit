"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Banknote, Check, Clock, CornerUpRight, Globe, House, MapPin, MessageCircle, Phone, Share2, Sofa, UserRoundCheck, type LucideIcon } from "lucide-react";
import { startChat } from "@/app/actions/social";
import { priceText, unitLabel } from "@/lib/format";
import { kinds } from "@/lib/kinds";
import type { Listing } from "@/lib/types";
import { ActionForm, Submit } from "./forms";
import { kindFact, SaveButton } from "./ListingRow";
import { Avatar, Cover, Credit, FairPrice, photoUrl, Rating, SourceTag, Verified } from "./ui";

// One place, shown beside the map so you never lose the map.
export function PlaceCard({ l, onBack }: { l: Listing; onBack: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (copied) { const t = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(t); } }, [copied]);
  // Counts how many people open a place, without saving who they are. This decides what "Popular" shows.
  useEffect(() => { fetch("/api/pulse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: l.id, what: "opens" }) }).catch(() => {}); }, [l.id]);
  async function share() {
    const url = `${location.origin}/listing/${l.id}`;
    try { if (navigator.share) await navigator.share({ title: l.title, url }); else { await navigator.clipboard.writeText(url); setCopied(true); } } catch {}
  }
  const a = l.attrs, facts = ([
    [MapPin, l.source === "atlas" ? [l.address, l.area].filter(Boolean).join(", ") : l.area], [Phone, a.extra?.phone], [Clock, a.hours], [House, a.includes?.length && `Included: ${a.includes.join(", ")}`], [Sofa, a.furnished && "Furnished"],
    [Banknote, a.depositMonths ? `Deposit: ${a.depositMonths} month${a.depositMonths > 1 ? "s" : ""}` : ""], [Globe, a.setup], [UserRoundCheck, a.experience],
  ] as [LucideIcon, string | undefined | false | 0][]).filter(([, t]) => t);
  return (
    <article className="placecard">
      <div className={l.photos.length || a.photo ? "hero" : "hero plainhero"}>
        {l.photos.length > 1 ? <div className="strip">{l.photos.map((p) => <img key={p} src={photoUrl(p)} alt="" />)}</div> : <Cover l={l} big />}
        <button type="button" className="back" onClick={onBack}><ArrowLeft size={20} aria-hidden />Back</button>
        <Credit l={l} />
      </div>
      <div className="inside">
        <div className="headpart">
          <h2>{l.title}{l.owner?.verified && <Verified />}</h2>
          {(kinds[l.kind].openReviews || l.ratingCount > 0) && <p className="line"><Rating avg={l.ratingAvg} count={l.ratingCount} /></p>}
          <p className="quiet">{kindFact(l) || kinds[l.kind].one} <SourceTag l={l} /></p>
          {l.priceMin != null && <p className="cost"><b>{priceText(l)}</b>{l.priceMin > 0 && ` ${unitLabel(l.priceUnit)}`}</p>}
          <FairPrice fair={l.fair} full />
        </div>
        <div className="acts">
          <Link className="act main" href={`/go?listing=${l.id}`}><i><CornerUpRight size={20} aria-hidden /></i><span>Directions</span></Link>
          {l.owner && <ActionForm action={startChat}><input type="hidden" name="listing" value={l.id} /><Submit className="act"><i><MessageCircle size={20} aria-hidden /></i><span>Message</span></Submit></ActionForm>}
          <span className="act savewrap"><SaveButton id={l.id} saved={l.saved} /><span aria-hidden>Save</span></span>
          <button type="button" className="act" onClick={share}><i>{copied ? <Check size={20} aria-hidden /> : <Share2 size={20} aria-hidden />}</i><span>{copied ? "Copied" : "Share"}</span></button>
        </div>
        {l.underReview && <p className="warn">Several people reported this. Our team is checking it. Do not send money.</p>}
        {!!l.match?.reasons.length && <ul className="whys">{l.match.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        {l.description && <p className="desc">{l.description}</p>}
        <ul className="quickfacts">{facts.map(([Icon, t]) => <li key={String(t)}><Icon size={20} aria-hidden /><span>{t}</span></li>)}</ul>
        {l.owner && <Link href={`/u/${l.owner.username}`} className="personline"><Avatar name={l.owner.name} photo={l.owner.avatar} size={40} /><b>{l.owner.name}</b></Link>}
        <Link className="btn ghost wide" href={`/listing/${l.id}`}>Reviews and all details</Link>
      </div>
    </article>
  );
}
