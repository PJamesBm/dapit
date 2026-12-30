import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Briefcase, CalendarDays, GraduationCap, House, MapPin } from "lucide-react";
import { startChat } from "@/app/actions/social";
import { ActionForm, Submit } from "@/components/forms";
import { ListingRow } from "@/components/ListingRow";
import { Report } from "@/components/Report";
import { Reviews } from "@/components/Reviews";
import { Avatar, photoUrl, Rating, Verified } from "@/components/ui";
import { getMe } from "@/lib/auth";
import { dayText, monthYear } from "@/lib/format";
import { haveTalked, listingsOf, reviewsFor } from "@/lib/listings";
import { eventsOf, personByUsername } from "@/lib/people";

type Props = { params: Promise<{ username: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await personByUsername((await params).username))?.name ?? "Profile" };
}
const eventText: Record<string, (d: string) => string> = {
  joined: () => "Joined", verified: (d) => `Verified as ${d.toLowerCase()}`, listed: (d) => `Posted "${d}"`, renamed: (d) => `Changed name from ${d}`, listing_removed: (d) => `Had "${d}" removed by our team`,
};

export default async function Profile({ params }: Props) {
  const p = await personByUsername((await params).username);
  if (!p) notFound();
  const me = await getMe(), mine = me?.id === p.id;
  if (p.status === "suspended") return <main className="page narrow"><h1>{p.name}</h1><p className="banner badb">This account is suspended because of confirmed reports. If they still owe you something, keep your chat as proof and report it to the police.</p></main>;
  const [listings, reviews, events, talked] = await Promise.all([listingsOf(p.id), reviewsFor("person", p.id), eventsOf(p.id), me && !mine ? haveTalked(me.id, p.id) : false]);
  const about = [[MapPin, "Lives in", p.city], [House, "From", p.hometown], [GraduationCap, "", p.school], [Briefcase, "Works at", p.workplace], [CalendarDays, "Joined", monthYear(p.createdAt)]] as const;
  return (
    <main className="profile">
      <div className="coverband">{p.cover && <img src={photoUrl(p.cover)} alt="" />}</div>
      <div className="page tight">
        <div className="idrow">
          <Avatar name={p.name} photo={p.avatar} size={132} />
          <div className="grow1"><h1>{p.name}{p.verifiedAs && <Verified as={p.verifiedAs} />}</h1><p className="quiet">@{p.username}{p.headline && `, ${p.headline}`}</p><Rating avg={p.ratingAvg} count={p.ratingCount} /></div>
          <div className="tools">
            {mine ? <Link className="btn ghost" href="/settings">Edit profile</Link> : <ActionForm action={startChat}><input type="hidden" name="person" value={p.id} /><Submit className="btn">Message</Submit></ActionForm>}
            {me && !mine && <Report person={p.id} what="this person" />}
          </div>
        </div>
        <div className="split flip">
          <aside className="side">
            <section><h2>About</h2>{p.bio && <p className="desc">{p.bio}</p>}<ul className="aboutlist">{about.filter(([, , v]) => v).map(([Icon, k, v]) => <li key={k + v}><Icon size={18} aria-hidden /><span>{k} <b>{v}</b></span></li>)}{p.verifiedAs && <li><BadgeCheck size={18} aria-hidden /><span>Verified as <b>{p.verifiedAs.toLowerCase()}</b></span></li>}</ul></section>
            <section><h2>Trust</h2><p className="trusthead"><b className={`trustword ${p.trust.tone}`}>{p.trust.label}</b><span>{p.trust.score} of 100 points</span></p>
              <ul className="trust">{p.trust.lines.map((x) => <li key={x.text}><span>{x.text}</span><b>{x.points < 0 ? x.points : `${x.points}/${x.max}`}</b><i style={{ "--w": `${x.max ? (x.points / x.max) * 100 : 100}%` } as any} className={x.points < 0 ? "minus" : ""} /></li>)}</ul></section>
          </aside>
          <div>
            <h2>Listings</h2>{listings.length ? <ul className="items">{listings.map((l) => <ListingRow key={l.id} l={l} />)}</ul> : <p className="quiet">Nothing posted right now.</p>}
            <h2>Reviews from people they dealt with</h2><Reviews list={reviews} meId={me?.id} person={p.id} ask={mine ? "People can review you after you have messaged each other." : talked ? true : me ? "You can write a review after you have messaged each other." : "Sign in to write a review."} />
            <h2>Account history</h2><ol className="history">{events.map((e) => <li key={e.id}><time>{dayText(e.created_at)}</time><span>{(eventText[e.type] ?? (() => e.type))(e.detail)}</span></li>)}</ol>
          </div>
        </div>
      </div>
    </main>
  );
}
