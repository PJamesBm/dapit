import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { setBlock } from "@/app/actions/social";
import { Chat } from "@/components/Chat";
import { ActionForm, Submit } from "@/components/forms";
import { Report } from "@/components/Report";
import { Visits } from "@/components/Visits";
import { Avatar, Verified } from "@/components/ui";
import { needMe } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { priceText, unitLabel } from "@/lib/format";
import { getListing, isBlocked, validId } from "@/lib/listings";
import { personById } from "@/lib/people";
import { ChatList } from "../ChatList";

export const metadata = { title: "Chat" };
export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await needMe(`/messages/${id}`);
  // Only the two people in a chat can open it.
  const c = validId(id) ? await one("select * from conversations where id = $1 and (starter_id = $2 or other_id = $2)", [id, me.id]) : null;
  if (!c) notFound();
  const side = c.starter_id === me.id ? "starter" : "other", otherId = c.starter_id === me.id ? c.other_id : c.starter_id;
  await query(`update conversations set ${side}_read_at = now() where id = $1`, [id]);
  const [person, listing, blocked, byMe, rows, visit] = await Promise.all([
    personById(otherId), c.listing_id ? getListing(c.listing_id, me) : null, isBlocked(me.id, otherId),
    one("select 1 from blocks where blocker_id = $1 and blocked_id = $2", [me.id, otherId]),
    query("select * from (select id, sender_id, body, created_at from messages where conversation_id = $1 order by id desc limit 200) m order by id", [id]),
    one("select * from visits where conversation_id = $1 and status in ('asked','accepted') and at > now() - interval '3 hours' order by created_at desc limit 1", [id]),
  ]);
  const first = rows.map((m) => ({ id: String(m.id), mine: m.sender_id === me.id, body: m.body, at: new Date(m.created_at).toISOString() }));
  const p = person!;
  return (
    <main className="chatpage open">
      <ChatList me={me.id} open={id} />
      <section className="chat">
        <header>
          <Link href="/messages" className="icon onlyphone" aria-label="All chats"><ArrowLeft size={22} /></Link>
          <Avatar name={p.name} photo={p.avatar} size={42} />
          <div>{p.status === "deleted" ? <b>{p.name}</b> : <Link href={`/u/${p.username}`}><b>{p.name}</b></Link>}{p.verifiedAs && <Verified as={p.verifiedAs} />}<br /><span className={`trustword ${p.trust.tone}`}>{p.trust.label}</span></div>
          <div className="tools">
            <Report person={p.id} what="this person" />
            <ActionForm action={setBlock} confirm={byMe ? undefined : `Block ${p.name}? You will not be able to message each other.`}><input type="hidden" name="person" value={p.id} /><Submit className="link quietlink" name="to" value={byMe ? "off" : "on"}>{byMe ? "Unblock" : "Block"}</Submit></ActionForm>
          </div>
        </header>
        {listing && <Link className="aboutline" href={`/listing/${listing.id}`}><b>{listing.title}</b><span>{priceText(listing)}{listing.priceMin != null && ` ${unitLabel(listing.priceUnit)}`}{listing.status === "closed" && ", taken"}</span></Link>}
        {!blocked && p.status === "active" && <Visits key={visit ? visit.id + visit.status : "none"} chat={id} kind={listing?.kind ?? null} visit={visit ? { id: visit.id, mine: visit.asker_id === me.id, at: new Date(visit.at).toISOString(), place: visit.place, status: visit.status } : null} />}
        <Chat key={id} id={id} first={first} kind={listing?.kind ?? null} canSend={!blocked && p.status === "active"} />
      </section>
    </main>
  );
}
