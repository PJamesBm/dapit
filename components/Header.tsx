"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, Bookmark, CircleHelp, CornerUpRight, Map as MapIcon, MessageCircle, Plus, UserRound, UsersRound } from "lucide-react";
import { Beta } from "./Beta";
import { Help } from "./Help";
import { Mark } from "./Logo";
import { Avatar } from "./ui";
import { ActionForm, Submit } from "./forms";
import { signOut } from "@/app/actions/account";
import type { Me } from "@/lib/types";
import { site } from "@/lib/site";

export function Header({ me, apk }: { me: Me | null; apk?: string }) {
  const path = usePathname();
  const [unread, setUnread] = useState(0), [notices, setNotices] = useState(0), [menu, setMenu] = useState(false), [help, setHelp] = useState(false), [going, setGoing] = useState(false);
  const first = useRef(true);
  // On the finished site, a small helper shows a friendly page when there is no internet (public/sw.js).
  useEffect(() => { if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {}); }, []);
  useEffect(() => {
    if (!me) return;
    const check = () => { if (!document.hidden) fetch("/api/unread").then((r) => r.json()).then((d) => { setUnread(d.n); setNotices(d.notices); }).catch(() => {}); };
    check(); document.addEventListener("visibilitychange", check);
    const t = setInterval(check, 60_000);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", check); };
  }, [me, path]);
  // A new page: the wheels turn for a moment, as if the jeepney drives you there.
  useEffect(() => { setMenu(false); setHelp(false); if (first.current) { first.current = false; return; } setGoing(true); const t = setTimeout(() => setGoing(false), 900); return () => clearTimeout(t); }, [path]);

  // The windows. The words are the ones people already know. "phone: false" means it moves to the driver's menu on a small screen.
  const links = [
    { href: "/", label: "Map", Icon: MapIcon },
    { href: "/go", label: "Directions", Icon: CornerUpRight },
    { href: "/tagbo", label: "Tagbo", Icon: UsersRound },
    { href: "/saved", label: "Saved", Icon: Bookmark, big: true },
    { href: "/post", label: "Post", Icon: Plus },
    { href: "/messages", label: "Messages", Icon: MessageCircle, n: unread },
  ];
  const on = (href: string) => (href === "/" ? path === "/" : path.startsWith(href)), map = path === "/" || path === "/go" || path.startsWith("/tagbo");
  return (
    <header className={`dock${map ? " onmap" : ""}${path === "/" ? " full" : ""}${menu ? " menuopen" : ""}`}>
      <div className={going ? "jeep going" : "jeep"}>
        <div className="roof">
          <Link href="/" className="word" aria-label={`${site.name}, to the map`}><Mark size={25} /><span>dapit<i /></span><em className="hidephone">beta</em></Link>
          <button type="button" className="helpsign" aria-expanded={help} onClick={() => setHelp(true)}><CircleHelp size={18} aria-hidden /> Help</button>
        </div>
        <div className="cabin">
          <nav aria-label="Main">
            {links.map(({ href, label, Icon, n, big }) => (
              <Link key={href} href={href} className={big ? "hidephone" : undefined} aria-current={on(href) ? "page" : undefined}><Icon size={24} aria-hidden /><span>{label}</span>{!!n && <b className="count">{n}</b>}</Link>
            ))}
          </nav>
          <div className="account" onKeyDown={(e) => e.key === "Escape" && setMenu(false)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false); }}>
            {me ? <button type="button" className="who" aria-expanded={menu} aria-label={notices ? `Your account, ${notices} new` : "Your account"} onClick={() => setMenu(!menu)}><Avatar name={me.name} photo={me.avatar} size={28} /><span>Me</span>{!!notices && <b className="count">{notices}</b>}</button>
              : <Link href="/login" className="who"><UserRound size={24} aria-hidden /><span>Sign in</span></Link>}
          {me && menu && (
            <div className="menu">
              <p><b>{me.name}</b><br /><span className="quiet">@{me.username}</span></p>
              <Link href="/notifications"><Bell size={17} aria-hidden /> Notifications{!!notices && <b className="count">{notices}</b>}</Link>
              <Link href="/saved" className="onlyphone">Saved</Link>
              <Link href={`/u/${me.username}`}>Your profile</Link>
              <Link href="/my">Your listings</Link>
              <Link href="/settings/personal">Your places and tastes</Link>
              <Link href="/settings">Settings</Link>
              {me.role === "admin" && <Link href="/admin">Admin</Link>}
              <ActionForm action={signOut}><Submit className="link">Sign out</Submit></ActionForm>
            </div>
          )}
          </div>
        </div>
        {/* The side of the jeepney. On the map, the ask bar moves in here (components/Explore.tsx). */}
        <div className="side" id="side" />
        <i className="wheel w1" aria-hidden /><i className="wheel w2" aria-hidden />
      </div>
      {help && <Help me={!!me} apk={apk} onClose={() => setHelp(false)} />}
      <Beta />
    </header>
  );
}
