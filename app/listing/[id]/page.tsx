import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { startChat } from "@/app/actions/social";
import { ActionForm, Submit } from "@/components/forms";
import { SaveButton } from "@/components/ListingRow";
import { MapView } from "@/components/MapView";
import { Report } from "@/components/Report";
import { Reviews } from "@/components/Reviews";
import { Avatar, Cover, Credit, FairPrice, NoteIcon, photoUrl, Price, Rating, SourceTag, Verified } from "@/components/ui";
import { getMe } from "@/lib/auth";
import { ago, dayText, distanceText, peso, priceText, unitLabel } from "@/lib/format";
import { getListing, haveTalked, placesOf, reviewsFor, searchListings, wikiLink } from "@/lib/listings";
import { kinds } from "@/lib/kinds";
import { noFilters } from "@/lib/filters";
import { notesNear } from "@/lib/notes";
import { noteKinds } from "@/lib/options";
import { makePlans } from "@/lib/plan";
import { personById } from "@/lib/people";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await getListing((await params).id, null);
  return l ? { title: l.title, description: `${priceText(l)}${l.priceMin != null ? " " + unitLabel(l.priceUnit) : ""}, ${l.area}. ${l.description.slice(0, 120)}` } : {};
}

export default async function ListingPage({ params, searchParams }: Props) {
  const me = await getMe();
  const l = await getListing((await params).id, me);
  if (!l) notFound();
  const { done } = await searchParams;
  const [reviews, owner, notes] = await Promise.all([reviewsFor("listing", l.id), l.owner ? personById(l.owner.id) : null, notesNear(l.lat, l.lng, 0.4, me?.id)]);
  // "Your month here": rent, meals nearby, and rides to school or work if you saved one.
  const goal = l.kind === "stay" && me ? (await placesOf(me.id)).find((x) => x.kind === "school" || x.kind === "work") : undefined;
  const month = l.kind === "stay" && l.priceMin ? makePlans({ income: 0, to: goal ?? { lat: l.lat, lng: l.lng, label: "" }, meals: 2, days: 5, other: 0, maxMinutes: 999 }, [l], [], (await searchListings({ ...noFilters, kind: "eat", sort: "price_asc" }, me)).listings)[0] : null;
  const mine = !!me && l.owner?.id === me.id, a = l.attrs;
  const mayReview = mine ? "People who visit or message you can review this." : !me ? "Sign in to write a review." : kinds[l.kind].openReviews || (l.owner && (await haveTalked(me.id, l.owner.id))) ? true : "You can review this after you and the owner have messaged each other.";

  const wiki = l.source === "curated" ? await wikiLink(l.id) : null;
  const facts: [string, string | undefined | false | null][] = l.kind === "eat"
    ? [["Cuisine", a.cuisines?.join(", ")], ["Ways to eat", a.service?.join(", ")], ["Hours", a.hours]]
    : l.kind === "stay"
      ? [["Type", a.stayType], ["Open to", { anyone: "Anyone", women: "Women only", men: "Men only" }[a.who ?? "anyone"]], ["Bedrooms", a.bedrooms?.toString()], ["Bathrooms", a.bathrooms?.toString()], ["Furnished", a.furnished ? "Yes" : "No"], ["Included", a.includes?.join(", ")],
        ["Deposit", a.depositMonths != null && (a.depositMonths ? `${a.depositMonths} month${a.depositMonths > 1 ? "s" : ""}${l.priceMin ? `, ${peso(a.depositMonths * l.priceMin)}` : ""}` : "None")], ["Free from", a.availableFrom && dayText(a.availableFrom)]]
      : l.kind !== "work" ? kinds[l.kind].extras.map((x) => [x.label, a.extra?.[x.name] && (x.type === "date" ? dayText(a.extra[x.name]) : a.extra[x.name])] as [string, string | undefined]) : [["Employer", a.company], ["Job type", a.jobType], ["Hours a week", a.hoursWeek?.toString()], ["Work place", a.setup], ["Experience", a.experience]];

  return (
    <main className="page">
      {done && <p className="banner">{done === "posted" ? "Your listing is on the map." : "Your changes are saved."}</p>}
      {l.status === "closed" && <p className="banner plainb">{kinds[l.kind].done}. This is no longer available.</p>}
      {l.status === "paused" && <p className="banner plainb">Only you can see this. It is hidden from the map.</p>}
      {l.status === "removed" && <p className="banner badb">Our team removed this listing after a report.</p>}
      {l.underReview && <p className="banner badb">Several people reported this. Our team is checking it. Do not send money.</p>}
      {l.photos.length > 0
        ? <div className={`gallery n${Math.min(l.photos.length, 3)}`}>{l.photos.map((p, i) => <a key={p} href={photoUrl(p)} target="_blank" rel="noreferrer"><img src={photoUrl(p)} alt={`${l.title}, photo ${i + 1}`} loading={i > 2 ? "lazy" : undefined} /></a>)}</div>
        : <div className={l.attrs.photo ? "onephoto" : "nophoto"}><Cover l={l} big /><Credit l={l} /></div>}
      <div className="split">
        <div>
          <h1>{l.title}</h1>
          <p className="line"><Price l={l} big /><Rating avg={l.ratingAvg} count={l.ratingCount} /><SourceTag l={l} /></p>
          <FairPrice fair={l.fair} full />
          <p className="quiet">{[l.address, l.area].filter(Boolean).join(", ")}. {l.source !== "curated" && l.source !== "atlas" && <>{l.source === "osm" ? "Refreshed" : "Posted"} {ago(l.source === "osm" ? l.updatedAt : l.createdAt)}.</>}</p>
          {!!l.match?.reasons.length && <ul className="whys">{l.match.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
          {l.description && <p className="desc">{l.description}</p>}
          <dl className="facts">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {a.website && <p><a href={a.website} target="_blank" rel="noreferrer nofollow ugc">Visit their website</a></p>}
          {month && month.food > 0 && (
            <section className="monthhere"><h2>A month here</h2>
              <p className="bigleft"><span>About</span> <b>{peso(Math.round((month.rent + month.food + month.rides) / 100) * 100)}</b> <span>before bills</span></p>
              <ul><li><b>{peso(month.rent)}</b> rent</li><li><b>{peso(month.food)}</b> two meals a day, near {peso(month.meal)} each</li>{goal && <li><b>{month.walk ? "Free" : peso(month.rides)}</b> {month.walk ? `${month.minutes} min walk to ${goal.label}` : `jeepney to ${goal.label}, 5 days a week`}</li>}</ul>
              </section>
          )}
          <h2>Where it is</h2>
          <div className="smallmap"><MapView label={`Map of ${l.title}`} start={{ lat: l.lat, lng: l.lng, zoom: l.approx ? 14.8 : 16 }} pin={l.approx ? null : { lat: l.lat, lng: l.lng }} area={l.approx ? { type: "circle", lat: l.lat, lng: l.lng, km: 0.25, label: "" } : null} /></div>
          <p className="quiet">{l.approx ? "Somewhere in this circle. The owner shares the exact address in chat. " : ""}{l.nearest && `${distanceText(l.nearest.km)} in a straight line from ${l.nearest.label}. `}</p>
          <Link className="btn" href={`/go?listing=${l.id}`}>Take me there</Link>
          {notes.length > 0 && <><h2>What neighbors say about these streets</h2><ul className="notelist">{notes.slice(0, 6).map((n) => <li key={n.id}><NoteIcon kind={n.kind} /><span><b>{noteKinds[n.kind]?.label}</b>{n.body && `. ${n.body}`} <span className="quiet">{n.yes ? `${n.yes} confirmed` : "Not confirmed yet"}, {ago(n.createdAt)}</span></span></li>)}</ul></>}
          <h2>Reviews</h2>
          <Reviews list={reviews} meId={me?.id} listing={l.id} ask={mayReview} />
        </div>
        <aside className="side">
          {owner && l.owner ? (
            <section>
              <Link href={`/u/${l.owner.username}`} className="personline"><Avatar name={l.owner.name} photo={l.owner.avatar} size={52} /><span><b>{l.owner.name}</b>{owner.verifiedAs && <Verified as={owner.verifiedAs} />}<br /><span className={`trustword ${owner.trust.tone}`}>{owner.trust.label}</span></span></Link>
              {mine ? <Link className="btn wide" href={`/listing/${l.id}/edit`}>Edit listing</Link> : <ActionForm action={startChat}><input type="hidden" name="listing" value={l.id} /><Submit className="btn wide">{kinds[l.kind].ask}</Submit></ActionForm>}
            </section>
          ) : <section><p><b>Nobody manages this page yet.</b></p><p className="quiet">{l.source === "curated" || l.source === "atlas" ? "Dapit added this place. Check opening hours before you go." : "The details come from OpenStreetMap, a free map made by volunteers, so check before you go."}</p>{wiki && <a href={wiki} target="_blank" rel="noreferrer">Read about it on Wikipedia</a>}</section>}
          {!mine && <SaveButton id={l.id} saved={l.saved} wide />}
          {kinds[l.kind].safety && <section className="safety"><b>Before you pay anything</b><p>{kinds[l.kind].safety}</p></section>}
          {!mine && me && <Report listing={l.id} what="this listing" />}
        </aside>
      </div>
    </main>
  );
}
