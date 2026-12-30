import Link from "next/link";
import { Avatar, Verified } from "@/components/ui";
import { ago } from "@/lib/format";
import { chatsOf } from "@/lib/chats";

export async function ChatList({ me, open }: { me: string; open?: string }) {
  const chats = await chatsOf(me);
  return (
    <nav className="chats" aria-label="Your chats">
      <h1>Messages</h1>
      {!chats.length && <p className="quiet">No chats yet. Open a listing and message the owner.</p>}
      {chats.map((c) => (
        <Link key={c.id} href={`/messages/${c.id}`} aria-current={c.id === open ? "page" : undefined} className={c.unread && c.id !== open ? "unread" : undefined}>
          <Avatar name={c.name} photo={c.avatar} size={46} />
          <span><span className="row"><b>{c.name}{c.verified && <Verified />}</b><small>{ago(c.at)}</small></span>{c.about && <small className="cut">{c.about}</small>}<span className="cut">{c.last}</span></span>
        </Link>
      ))}
    </nav>
  );
}
