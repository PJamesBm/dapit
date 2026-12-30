import { BadgeCheck, BedDouble, BedSingle, Beef, Briefcase, Building2, Calculator, ChefHat, Code, Coffee, Croissant, DoorOpen, Fish, Flame, GraduationCap, Hammer, Headset, Landmark, MapPin, PartyPopper, Wrench, House, IceCreamCone, Leaf, MoonStar, Palette, Pizza, Sandwich, Soup, Star, Utensils, Drumstick, type LucideIcon } from "lucide-react";
import { noteKinds } from "@/lib/options";
import { kinds, type Kind } from "@/lib/kinds";
import { site } from "@/lib/site";
import type { Fair, Listing } from "@/lib/types";
import { peso, priceText, unitLabel } from "@/lib/format";

// Grey shapes that show where the results will be, while they load.
export const Loading = ({ rows = 4, text = "Loading" }: { rows?: number; text?: string }) => <div className="skeleton" role="status"><span className="sr">{text}</span>{Array.from({ length: rows }, (_, i) => <div key={i} style={{ animationDelay: `${i * 90}ms` }}><span><i /><i /><i /></span><b /></div>)}</div>;

export const NoteIcon = ({ kind }: { kind: string }) => (
  <span className={`streetnote still ${noteKinds[kind]?.good ? "good" : "watch"}`} aria-hidden><svg viewBox="0 0 24 24"><path d={noteKinds[kind]?.icon} /></svg></span>
);
const fairText = { low: "Far below similar rooms. Visit before you pay.", good: "Good price for this area", normal: "Usual price for this area", high: "Pricier than similar rooms" };
export function FairPrice({ fair, full }: { fair: Fair | null | undefined; full?: boolean }) {
  if (!fair || (!full && fair.tone === "normal")) return null;
  return <p className={`fair ${fair.tone}`}>{fairText[fair.tone]}{full && <span> Similar rooms within 3 km cost about {peso(fair.typical)} ({fair.count} compared).</span>}</p>;
}

export const photoUrl = (id: string) => `/api/photos/${id}`;

export function Avatar({ name, photo, size = 40 }: { name: string; photo: string | null; size?: number }) {
  const letters = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {photo ? <img src={photoUrl(photo)} alt="" /> : letters}
    </span>
  );
}
export const Verified = ({ as }: { as?: string | null }) => (
  <span className="verified" title={as ? `Verified: ${as}` : "Verified"}><BadgeCheck size={16} aria-hidden /><span className="sr">Verified</span></span>
);
export function Rating({ avg, count }: { avg: number | null; count: number }) {
  if (!count || avg == null) return <span className="quiet">No reviews yet</span>;
  return <span className="rating"><Star size={14} fill="currentColor" aria-hidden /> <b>{avg.toFixed(1)}</b> <span className="quiet">({count})</span></span>;
}
export const Stars = ({ n }: { n: number }) => (
  <span className="stars" role="img" aria-label={`${n} out of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={15} fill={i <= n ? "currentColor" : "none"} aria-hidden />)}</span>
);

export function Price({ l, big }: { l: Pick<Listing, "kind" | "priceMin" | "priceMax" | "priceUnit"> & { source?: string }; big?: boolean }) {
  if (l.priceMin == null) return l.kind === "spot" || l.source === "atlas" ? null : <span className="quiet">Price not listed</span>;
  if (l.priceMin === 0 && !l.priceMax) return <span className={`price ${l.kind}${big ? " big" : ""}`}><b>Free</b></span>;
  return <span className={`price ${l.kind}${big ? " big" : ""}`}><b>{big ? priceText(l) : peso(l.priceMin)}</b> {unitLabel(l.priceUnit)}</span>;
}

// Listings without a photo show a simple drawing of what they are.
const pictures: Record<string, LucideIcon> = {
  Barbecue: Flame, Lechon: Beef, Seafood: Fish, Cafe: Coffee, Bakery: Croissant, Japanese: Soup, Korean: Soup, Chinese: Soup, Italian: Pizza, Vegetarian: Leaf, Desserts: IceCreamCone, American: Sandwich, Halal: MoonStar, Indian: Drumstick, Filipino: Utensils,
  Dorm: Building2, Bedspace: BedSingle, Room: DoorOpen, Studio: BedDouble, Apartment: Building2, House,
};
function pictureOf(l: Listing): LucideIcon {
  if (l.kind === "eat") return pictures[l.attrs.cuisines?.[0] ?? ""] ?? Utensils;
  if (l.kind === "stay") return pictures[l.attrs.stayType ?? ""] ?? BedDouble;
  if (l.kind !== "work") return ({ spot: Landmark, service: Wrench, event: PartyPopper } as Record<string, LucideIcon>)[l.kind] ?? MapPin;
  const t = l.title.toLowerCase();
  return /develop|program|software|web/.test(t) ? Code : /design|art/.test(t) ? Palette : /cook|chef|kitchen/.test(t) ? ChefHat : /support|call|agent/.test(t) ? Headset : /book|account|finance/.test(t) ? Calculator : /barista|coffee/.test(t) ? Coffee : /tutor|teach/.test(t) ? GraduationCap : /server|waiter|crew/.test(t) ? Utensils : /repair|build|carpent|event/.test(t) ? Hammer : Briefcase;
}
// A photo people uploaded, or the free one that came with a place from our own list.
export const pictureUrl = (l: Listing, big = false) => l.photos[0] ? photoUrl(l.photos[0]) : l.attrs.photo ? (big ? l.attrs.photo.src : l.attrs.photo.src.replace(/^(\/places\/.+)\.jpg$/, "$1-s.jpg")) : null;
export function Credit({ l }: { l: Listing }) {
  const p = !l.photos[0] && l.attrs.photo;
  return p ? <p className="credit">Photo by {p.by}, <a href={p.page} target="_blank" rel="noreferrer">{p.license}</a></p> : null;
}
export const KindIcon = ({ kind, size = 18 }: { kind: Kind; size?: number }) => <svg className="kindicon" viewBox="0 0 24 24" width={size} height={size} aria-hidden><path d={kinds[kind].icon} /></svg>;
export function Cover({ l, big }: { l: Listing; big?: boolean }) {
  const src = pictureUrl(l, big);
  if (src) return <span className="cover"><img src={src} alt="" loading="lazy" /></span>;
  const Picture = pictureOf(l);
  return <span className="cover sign" aria-hidden><Picture strokeWidth={1.4} /></span>;
}
export function SourceTag({ l }: { l: Listing }) {
  if (l.source === "sample") return <span className="tag">Sample</span>;
  if (l.source === "curated") return <span className="tag">Picked by {site.name}</span>;
  if (l.source === "osm") return <span className="tag">From OpenStreetMap</span>;
  if (l.source === "atlas") return <span className="tag">Overture Maps</span>;
  return null;
}
