"use client";
import Link from "next/link";
import { useState } from "react";
import { Bookmark } from "lucide-react";
import { toggleSave } from "@/app/actions/social";
import { kinds } from "@/lib/kinds";
import { dayText, distanceText } from "@/lib/format";
import type { Listing } from "@/lib/types";
import { Cover, FairPrice, Price, Rating, SourceTag, Verified } from "./ui";

export function SaveButton({ id, saved, wide }: { id: string; saved: boolean; wide?: boolean }) {
  const [on, setOn] = useState(saved);
  return (
    <button type="button" className={wide ? "btn ghost save" : "save icon"} aria-pressed={on} aria-label={on ? "Remove from saved" : "Save"} onClick={async () => { setOn(!on); try { setOn((await toggleSave(id)).saved); } catch (err) { setOn(on); throw err; } }}>
      <Bookmark size={20} fill={on ? "currentColor" : "none"} aria-hidden />{wide && (on ? "Saved" : "Save")}
    </button>
  );
}
export const kindFact = (l: Listing) => l.source === "atlas" && l.attrs.extra?.type ? l.attrs.extra.type : l.kind === "eat" ? l.attrs.cuisines?.slice(0, 2).join(", ") : l.kind === "stay" ? [l.attrs.stayType, l.attrs.who && l.attrs.who !== "anyone" ? `${l.attrs.who} only` : ""].filter(Boolean).join(", ") : l.kind === "work" ? [l.attrs.jobType, l.attrs.company].filter(Boolean).join(" at ") : [l.attrs.extra?.offers, l.attrs.extra?.when && dayText(l.attrs.extra.when), l.attrs.extra?.hours].filter(Boolean).join(", ") || (l.kind === "spot" ? "" : kinds[l.kind].one);

export function ListingRow({ l, active, onHover, from, onOpen }: { l: Listing; from?: string; onOpen?: (id: string) => void; active?: boolean; onHover?: (id: string | null) => void }) {
  return (
    <li id={`row-${l.id}`} className={active ? "item on" : "item"} onMouseEnter={() => onHover?.(l.id)} onMouseLeave={() => onHover?.(null)}>
      <div className="about">
        <h3>{onOpen ? <button type="button" onClick={() => onOpen(l.id)}>{l.title}</button> : <Link href={`/listing/${l.id}`}>{l.title}</Link>}{l.owner?.verified && <Verified />}</h3>
        <p className="line"><Price l={l} />{(l.ratingCount > 0 || kinds[l.kind].openReviews && l.kind !== "spot" || l.kind === "stay") && <Rating avg={l.ratingAvg} count={l.ratingCount} />}</p>
        <p className="quiet">{[kindFact(l), l.area.split(",")[0], from && l.km != null ? `${distanceText(l.km)} from ${from}` : ""].filter(Boolean).join(", ")}</p>
        {!!l.match?.reasons.length && <p className="why">{l.match.reasons[0]}</p>}
        <FairPrice fair={l.fair} />
        {l.underReview && <p className="warn">Several people reported this. Our team is checking it.</p>}
        {l.source !== "curated" && <SourceTag l={l} />}
      </div>
      <div className="thumb2"><Cover l={l} /><SaveButton id={l.id} saved={l.saved} /></div>
    </li>
  );
}
