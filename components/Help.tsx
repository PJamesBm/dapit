"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bookmark, Download, CornerUpRight, Map as MapIcon, MessageCircle, Mic, Plus, UsersRound, X } from "lucide-react";

const parts = [
  { href: "/", Icon: MapIcon, title: "Map", text: "Find food, a room, a job, or any place in Cebu." },
  { href: "/go", Icon: CornerUpRight, title: "Directions", text: "A voice brings you there. It tells you what you will see, like \"turn after the Jollibee\"." },
  { href: "/tagbo", Icon: UsersRound, title: "Tagbo", text: "Meeting friends? Find a place that is fair for everyone." },
  { href: "/saved", Icon: Bookmark, title: "Saved", text: "The places you kept for later." },
  { href: "/post", Icon: Plus, title: "Post", text: "Put your room, job or shop on the map. It is free." },
  { href: "/messages", Icon: MessageCircle, title: "Messages", text: "Talk with owners and employers." },
];

/** One screen that says what every button does, in plain words, with bigger letters for who needs them. */
export function Help({ me, apk, onClose }: { me: boolean; apk?: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  // The download shows only where it helps: on the website, not inside the app itself.
  const [inApp, setInApp] = useState(true);
  useEffect(() => { box.current?.showModal(); setInApp(matchMedia("(display-mode: standalone)").matches || document.referrer.startsWith("android-app://")); }, []);
  return (
    <dialog ref={box} className="helpbox" aria-label="Help" onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose(); }}>
      <div>
        <header><h2>How can Dapit help?</h2><button type="button" className="icon" aria-label="Close help" onClick={onClose}><X size={24} /></button></header>
        <ul>{parts.map(({ href, Icon, title, text }) => <li key={href}><Link href={href} onClick={onClose}><span className="pane"><Icon size={24} aria-hidden /></span><span><b>{title}</b><small>{text}</small></span></Link></li>)}</ul>
        <p className="speaktip"><Mic size={22} aria-hidden /> <span>You do not have to type. Press the round light in front of the jeepney and say what you need.</span></p>
        {apk && !inApp && <a className="btn getapp" href={apk}><Download size={20} aria-hidden /> Get the Android app</a>}
        <div className="easier"><Switch name="big" label="Bigger letters" /><Switch name="calm" label="Less movement" /></div>
        {!me && <p className="quiet">You can use the map, directions and Tagbo without an account. <Link href="/signup" onClick={onClose}>Create a free account</Link> to save places, post, and send messages.</p>}
      </div>
    </dialog>
  );
}
// Both are remembered on this device. app/layout.tsx puts them back before the page shows.
function Switch({ name, label }: { name: "big" | "calm"; label: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(document.documentElement.dataset[name] === "1"), [name]);
  return <label className="switch">{label}<input type="checkbox" checked={on} onChange={(e) => { const v = e.target.checked; setOn(v); document.documentElement.dataset[name] = v ? "1" : ""; try { localStorage.setItem(name, v ? "1" : "0"); } catch {} }} /></label>;
}
