"use client";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, ChevronLeft, Layers, LocateFixed, MapPin, Mic, Minus, PenLine, Plus, Search, SlidersHorizontal, Star, X } from "lucide-react";
import { MapView, type MapHandle } from "./MapView";
import { ListingRow } from "./ListingRow";
import { PlaceCard } from "./PlaceCard";
import { GroupIcon, isEat, SpotCard, SpotRow, whereIs } from "./SpotCard";
import { Karon } from "./Karon";
import { NoteCard, NoteForm } from "./Notes";
import { KindIcon, Loading } from "./ui";
import { addAlert } from "@/app/actions/community";
import { circle, kmBetween, type Point } from "@/lib/geo";
import { describe, fromParams, noFilters, toParams, type Filters, type Sort } from "@/lib/filters";
import { kindList, kinds, type Kind } from "@/lib/kinds";
import type { Mood } from "@/lib/mapStyle";
import { cuisines, jobTypes, setups, stayTypes } from "@/lib/options";
import { canListen, listen, type Ears } from "@/lib/listen";
import { areas, everywhere, site, towns } from "@/lib/site";
import { moodNow } from "@/lib/sky";
import type { Listing, Note, Place, Shelf, Spot } from "@/lib/types";
import { partsOf, understand } from "@/lib/understand";

/* The map screen. It starts almost empty: a map, a search box and a few buttons.
   The panel on the left opens only when there is something to show. */

const examples = ["Cheap ramen near IT Park", "Botika duol sa Lahug", "Hotel in Moalboal"];
const quick = ["Hotels", "Pharmacy", "ATM", "Gas station", "Groceries", "Hospital"];
const board: [string, Kind][] = [["Food", "eat"], ["Rooms", "stay"], ["Jobs", "work"], ["Places to visit", "spot"], ["Shops", "shop"], ["Services", "service"], ["Events", "event"]];
const street = /\b(?:street|st|avenue|ave|road|rd|highway|barangay|brgy|sitio|purok|subdivision|village|dalan)\b/i;
type Found = { listings: Listing[]; total: number; spots: Spot[]; spotTotal: number; about?: string; lead?: boolean; instead?: boolean };
type Hints = { listings: { id: string; title: string; kind: Kind; what?: string; area: string }[]; spots: Spot[]; areas: { name: string; city: string }[] };
type Atlas = { ready: boolean; count: number; done?: number; text?: string; error?: string };
const remember = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };

// The answer in one line: "7 rooms near Lahug", not "7 results".
function headline(f: Filters, d: Found, total: number) {
  const one = total === 1, near = f.area?.type === "circle" ? ` near ${f.area.label === "You" ? "you" : f.area.label}` : f.area ? " in this area" : "";
  const what = d.about ? d.about.toLowerCase() : f.cuisines.length ? `${f.cuisines.join(" or ")} ${one ? "place" : "places"}` : f.stayTypes.length ? f.stayTypes.map((x) => x.toLowerCase() + (one ? "" : "s")).join(" or ") : f.jobTypes.length ? `${f.jobTypes.join(" or ").toLowerCase()} ${one ? "job" : "jobs"}` : f.kind !== "all" ? (one ? kinds[f.kind].one.toLowerCase() : kinds[f.kind].many) : f.q ? `${one ? "match" : "matches"} for "${f.q}"` : one ? "place" : "places";
  if (d.instead) return `No rooms posted${near} yet`;
  return total ? `${total.toLocaleString("en-PH")} ${what}${near}` : `No ${what}${near} yet`;
}

export function Explore({ start, places, signedIn }: { start: string; places: Place[]; signedIn: boolean }) {
  const [f, setF] = useState<Filters>(() => fromParams(new URLSearchParams(start)));
  const [found, setFound] = useState<Found | null>(null);
  const [shelves, setShelves] = useState<Shelf[] | null>(null), [popular, setPopular] = useState(false);
  const [failed, setFailed] = useState(false), [loading, setLoading] = useState(false);
  const [active, setActive] = useState<string | null>(null), [picked, setPicked] = useState<string | null>(null);
  const [shown, setShown] = useState(30), [filtering, setFiltering] = useState(false), [folded, setFolded] = useState(false), [asking, setAsking] = useState(false);
  const [drawing, setDrawing] = useState<[number, number][] | null>(null), [wandered, setWandered] = useState(false);
  const [text, setText] = useState(f.q), [note, setNote] = useState("");
  const [mood, setMood] = useState<Mood>("day"), [tall, setTall] = useState(false), [layers, setLayers] = useState(false);
  const [showNotes, setShowNotes] = useState(false), [notes, setNotes] = useState<Note[]>([]), [openNote, setOpenNote] = useState<string | null>(null);
  const [noting, setNoting] = useState<false | "tap" | Point>(false);
  const [atlas, setAtlas] = useState<Atlas | null>(null), [hints, setHints] = useState<Hints | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null), [twin, setTwin] = useState<Listing | null>(null); // the open place, and its page on Dapit if it has one
  const sentence = useRef(""), openNext = useRef("");
  const [signs, setSigns] = useState<{ id: string; kind: string; lat: number; lng: number; yes: number; minutes: number }[]>([]), [flow, setFlow] = useState(false), [hearing, setHearing] = useState(false), ears = useRef<Ears | null>(null);
  const map = useRef<MapHandle>(null), sheet = useRef<HTMLDivElement>(null), refit = useRef(!!start);

  const change = useCallback((part: Partial<Filters>) => { setF((old) => ({ ...old, ...part })); setShown(30); setPicked(null); setSpot(null); setPopular(false); setFolded(false); setWandered(false); }, []);
  const parts = useMemo(() => partsOf(f), [f]);
  const home = !parts.length; // nothing asked yet
  const list = useMemo(() => (home ? shelves?.[0]?.listings : found?.listings) ?? [], [home, shelves, found]);
  const chosen = list.find((l) => l.id === picked);
  const spots = useMemo(() => (home ? [] : found?.spots ?? []), [home, found]);
  const busy = !!(drawing || noting);
  // Places without a price tag get the big black pin when you open them, or point at them in the list.
  const pointed = useMemo(() => { const l = list.find((x) => x.id === (active ?? picked)); return l && l.priceMin == null ? { id: l.id, name: l.title, lat: l.lat, lng: l.lng } : null; }, [list, active, picked]);
  const open = !busy && (!home || popular || !!chosen || !!spot || filtering), shut = open && folded;

  /* ---- Getting the listings ---- */
  useEffect(() => { fetch("/api/shelves").then((r) => r.json()).then((d) => setShelves(d.shelves)).catch(() => { setShelves([]); setFailed(true); }); }, []);
  useEffect(() => {
    const q = toParams(f, true).toString();
    if (location.pathname === "/" && !(home && new URLSearchParams(location.search).has("spot"))) history.replaceState(history.state, "", q ? "/?" + q : "/");
    if (home) { setFound(null); setLoading(false); return; }
    const stop = new AbortController();
    setLoading(true);
    // The short wait avoids a request for every key press.
    const t = setTimeout(async () => {
      try {
        const asked = toParams(f), see = map.current?.box();
        if (sentence.current) asked.set("say", sentence.current);
        if (see && !f.area) asked.set("view", see.map((n) => n.toFixed(4)).join(","));
        const res = await fetch("/api/listings?" + asked, { signal: stop.signal });
        if (!res.ok) throw new Error();
        const d: Found = await res.json();
        // A street, a barangay, or a name nobody knows: ask the address search, but only after you pressed Enter.
        const words = sentence.current;
        if (words && f.q && (street.test(words) || d.listings.length + d.spots.length === 0)) {
          const r = await fetch("/api/geocode?q=" + encodeURIComponent(words), { signal: stop.signal }).then((x) => x.json()).catch(() => null);
          const extra: Spot[] = (r?.results ?? []).slice(0, 4).map((x: any) => ({ name: x.name.split(",")[0], type: (x.type[0].toUpperCase() + x.type.slice(1)).replace(/_/g, " "), group: "office", lat: x.lat, lng: x.lng, address: x.name.split(",").slice(1).join(",").trim(), town: "", phone: "", web: "" }));
          d.spots = [...extra, ...d.spots]; d.spotTotal += extra.length;
        }
        setFound(d); setFailed(false); setLoading(false);
        if (refit.current) {
          refit.current = false;
          if (f.area?.type === "circle") map.current?.fit(circle(f.area, f.area.km));
          else if (!f.area && d.listings.length + d.spots.length) map.current?.fit([...d.listings.slice(0, 14), ...d.spots.slice(0, d.about ? 14 : 5)].map((l) => [l.lng, l.lat]));
          const l = d.listings.find((x) => x.id === openNext.current); openNext.current = "";
          if (l) { setPicked(l.id); setTimeout(() => map.current?.fly(l, 16, 1.2), 60); } else if (d.spots.length && (d.lead && d.spots[0].name.toLowerCase() === words.toLowerCase() || !d.listings.length && d.spots.length === 1)) openSpot(d.spots[0]);
        }
      } catch { if (!stop.signal.aborted) { setFailed(true); setLoading(false); } }
    }, 150);
    return () => { clearTimeout(t); stop.abort(); };
  }, [f, home]);
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(""), 6000); return () => clearTimeout(t); } }, [note]);
  useEffect(() => { setMood(moodNow()); }, []);
  // Links from the landing page look like /?say=cheap+ramen
  useEffect(() => {
    const p = new URLSearchParams(start), s = p.get("say"), one = p.get("spot");
    if (s) say(s.slice(0, 120));
    const [lat, lng] = (one ?? "").split(",").map(Number);
    if (one && Number.isFinite(lat) && Number.isFinite(lng)) press({ lat, lng }); else if (one) openSpot({ id: one, name: "", lat: 0, lng: 0 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The list of every place in Cebu. The first time, it is downloaded in the background, and this shows how far it is.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>, on = true;
    const look = () => fetch("/api/atlas/state").then((r) => r.json()).then((s: Atlas) => { if (!on) return; setAtlas(s); if (!s.ready) t = setTimeout(look, s.error ? 20_000 : 2500); }).catch(() => { if (on) t = setTimeout(look, 10_000); });
    look(); return () => { on = false; clearTimeout(t); };
  }, []);
  // Suggestions and layers close when you press anything outside them.
  useEffect(() => {
    if (!asking && !layers) return;
    const off = (e: PointerEvent) => { const t = e.target as HTMLElement; if (!t.closest(".searchwrap")) setAsking(false); if (!t.closest(".layerwrap")) setLayers(false); };
    addEventListener("pointerdown", off); return () => removeEventListener("pointerdown", off);
  }, [asking, layers]);
  useEffect(() => { sheet.current?.querySelector(".panel")?.scrollTo({ top: 0 }); }, [f, filtering]);

  /* ---- Asking: the sentence becomes filters (lib/understand.ts) ---- */
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  function ask(words: string) {
    clearTimeout(typing.current);
    const r = understand(words, places);
    sentence.current = words.trim(); refit.current = true; setHints(null); setFiltering(false); change(r.filters);
    if (r.nearMe) choose("me", r.filters);
  }
  function type(value: string) {
    // While you type, places drop down. The full search runs when you press Enter.
    setText(value); setAsking(true); clearTimeout(typing.current);
    if (value.trim().length < 2) { setHints(null); return; }
    typing.current = setTimeout(async () => {
      const c = map.current?.center(), d = await fetch(`/api/atlas/suggest?q=${encodeURIComponent(value)}${c ? `&at=${c.lat.toFixed(3)},${c.lng.toFixed(3)}` : ""}`).then((r) => r.json()).catch(() => null);
      if (d && (document.getElementById("q") as HTMLInputElement | null)?.value === value) setHints(d);
    }, 130);
  }
  const say = (words: string) => { setText(words); setAsking(false); (document.activeElement as HTMLElement | null)?.blur(); ask(words); };
  const clear = () => { clearTimeout(typing.current); setText(""); setHints(null); sentence.current = ""; setSpot(null); setFiltering(false); change({ ...noFilters }); };

  /* ---- Street notes ---- */
  const loadNotes = useCallback(async () => {
    const b = map.current?.box();
    if (b) await fetch("/api/notes?box=" + b.map((n) => n.toFixed(5)).join(",")).then((r) => r.json()).then((d) => setNotes(d.notes)).catch(() => {});
  }, []);
  useEffect(() => { if (showNotes) loadNotes(); else { setNotes([]); setOpenNote(null); setNoting(false); } }, [showNotes, loadNotes]);

  // What people reported on the roads you are looking at.
  const loadSigns = useCallback(() => { const b = map.current?.box(); if (b && b[2] - b[0] < 0.5) fetch("/api/reports?box=" + b.map((n) => n.toFixed(4)).join(",")).then((r) => r.json()).then((d) => setSigns(d.reports ?? [])).catch(() => {}); }, []);
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) loadSigns(); }, 60_000); return () => { clearInterval(t); ears.current?.stop(); }; }, [loadSigns]);
  function speakIt() {
    if (hearing) { ears.current?.stop(); return setHearing(false); }
    if (!canListen()) return setNote("This browser cannot listen. Type instead, or open Dapit in Chrome or Edge.");
    setHearing(true); setText("");
    ears.current = listen("en", { words: setText, end: (w) => { setHearing(false); say(w); }, fail: (why) => { setHearing(false); setNote(why === "blocked" ? "The microphone is off for this site. Allow it in your browser." : "I didn't hear anything. Try again, a bit closer."); } });
  }
  async function alertMe() {
    if (!signedIn) return setNote("Sign in first, then we can alert you.");
    const r = await addAlert(toParams(f).toString(), describe(f)).catch(() => ({ error: "Could not save the alert. Try again.", ok: "" }));
    setNote(r.error ?? r.ok ?? "");
  }

  /* ---- The part of the map to search ---- */
  function around(lat: number, lng: number, km: number, label: string, secret = false, base?: Filters) {
    setDrawing(null); refit.current = true;
    change({ ...base, area: { type: "circle", lat, lng, km, label, secret } });
  }
  function locate(then: (p: Point) => void) {
    if (!navigator.geolocation) return setNote("This browser cannot share your location.");
    setNote("Finding you");
    navigator.geolocation.getCurrentPosition((p) => { setNote(""); then({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      () => setNote("Location is off for this site. Turn it on in your browser, or choose an area."), { timeout: 10_000 });
  }
  function choose(value: string, base?: Filters) {
    if (value === "") return change({ area: null });
    if (value === "me") return locate((p) => around(p.lat, p.lng, 1.5, "You", true, base));
    const a = everywhere.find((x) => x.name === value), p = places.find((x) => x.id === value);
    if (a) around(a.lat, a.lng, a.km, a.name);
    if (p) around(p.lat, p.lng, 1.5, p.label, true);
  }
  function searchHere() { const b = map.current?.box(); if (b) change({ area: { type: "view", box: b } }); }
  function finishDrawing() { if (drawing && drawing.length > 2) change({ area: { type: "shape", points: drawing } }); setDrawing(null); }

  /* ---- Any place in Cebu, and any point you press ---- */
  const land = (p: Point, zoom = 16.5) => requestAnimationFrame(() => { map.current?.fly(p, Math.max(zoom, 0), 1.3); setTimeout(() => map.current?.ripple(p, 0.08, 1), 1150); });
  const tidyUp = () => { setPicked(null); setOpenNote(null); setActive(null); setFiltering(false); setFolded(false); setAsking(false); setWandered(false); setSnapTo((x) => (x === "low" ? "mid" : x)); };
  const spotUrl = (id: string | null) => { if (home) history.replaceState(history.state, "", id ? `/?spot=${id}` : "/"); };
  function openSpot(s: { id?: string; name: string; type?: string } & Point & Partial<Spot>, move = true) {
    tidyUp(); setTwin(null);
    const bare: Spot = { type: "Place", group: "office", address: "", town: "", phone: "", web: "", ...s, ...(s.type && !s.group ? { type: (s.type[0].toUpperCase() + s.type.slice(1)).replace(/_/g, " ") } : {}) } as Spot;
    if (s.lat) { setSpot(bare); if (move) land(bare); }
    if (!s.id) return;
    spotUrl(s.id);
    fetch("/api/atlas/place?id=" + encodeURIComponent(s.id)).then((r) => r.json()).then((d: { spot?: Spot; listing?: Listing; error?: string }) => {
      if (!d.spot) return setNote(d.error ?? "That place could not be opened.");
      setSpot(d.spot); setTwin(d.listing ?? null); if (!s.lat) setTimeout(() => land(d.spot!), 600);
    }).catch(() => {});
  }
  async function press(p: Point) {
    tidyUp(); setTwin(null);
    const pin: Spot = { name: "Dropped pin", type: "A point on the map", group: "office", lat: p.lat, lng: p.lng, address: "", town: "", phone: "", web: "" };
    setSpot(pin); spotUrl(`${p.lat.toFixed(5)},${p.lng.toFixed(5)}`);
    if (start.includes("spot=") && !map.current?.center()) setTimeout(() => land(p), 900); else map.current?.goTo(p, undefined);
    const d = await fetch(`/api/atlas/place?at=${p.lat},${p.lng}`).then((r) => r.json()).catch(() => null);
    if (d?.near) setSpot((old) => (old?.lat === p.lat ? { ...pin, near: [d.near.name, d.near.town].filter(Boolean).join(", ") } : old));
  }
  const leaveSpot = () => { spotUrl(null); setSpot(null); setTwin(null); };

  /* ---- Opening one place ---- */
  const pick = useCallback((id: string) => {
    const l = list.find((x) => x.id === id);
    if (!l) return;
    setPicked(id); setSpot(null); setOpenNote(null); setActive(null); setFiltering(false); setFolded(false); setAsking(false); setWandered(false); setSnapTo((s) => (s === "low" ? "mid" : s));
    if (list.indexOf(l) >= shown) setShown(list.indexOf(l) + 1);
    requestAnimationFrame(() => { map.current?.fly(l, 16, 1.5); setTimeout(() => map.current?.ripple(l, 0.09, 1), 1350); });
  }, [list, shown]);
  const close = useCallback(() => { setPicked((id) => { requestAnimationFrame(() => document.getElementById(`row-${id}`)?.scrollIntoView({ block: "center" })); return null; }); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const field = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName);
      if (e.key === "Escape") { if (field) e.preventDefault(); if (layers) setLayers(false); else if (asking || field) { setAsking(false); (e.target as HTMLElement).blur?.(); } else if (filtering) setFiltering(false); else if (spot) leaveSpot(); else if (picked) close(); else if (popular) setPopular(false); }
      if (!field && e.key === "/") { e.preventDefault(); document.getElementById("q")?.focus(); }
    };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [layers, asking, filtering, picked, popular, close, spot]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- The sheet on phones: drag it up and down ---- */
  // The ask bar lives in the menu, which is the same on every page. So we look for its place there once the page is on the screen.
  const [side, setSide] = useState<HTMLElement | null>(null), [hello, setHello] = useState(false);
  useEffect(() => { setSide(document.getElementById("side")); let known = "1"; try { known = localStorage.getItem("hello") ?? ""; localStorage.setItem("hello", "1"); } catch {} if (known || location.search) return;
    // The beta note goes first (components/Beta.tsx). After that, Dapit says hello.
    const greet = () => { setHello(true); setAsking(true); }; let noted = "1"; try { noted = localStorage.getItem("beta") ?? ""; } catch {}
    if (noted) return greet(); addEventListener("beta", greet, { once: true }); return () => removeEventListener("beta", greet); }, []);
  useEffect(() => { if (hello && !asking) setHello(false); }, [asking]); // eslint-disable-line react-hooks/exhaustive-deps
  const [snapTo, setSnapTo] = useState<"low" | "mid" | "full">("mid"), [wide, setWide] = useState(true);
  useEffect(() => { const q = window.matchMedia("(min-width: 821px)"), on = () => setWide(q.matches); on(); q.addEventListener("change", on); return () => q.removeEventListener("change", on); }, []);
  const pad = useMemo(() => (wide ? { left: open && !shut ? 544 : 0, top: 30 } : { top: 150, bottom: open ? (snapTo === "low" ? 112 : Math.round(innerHeight * 0.52)) : 20 }), [wide, open, shut, snapTo]);
  const drag = useRef({ y: 0, h: 0, at: 0, moved: false });
  const grab = (e: React.PointerEvent) => { if (wide || !sheet.current) return; drag.current = { y: e.clientY, h: sheet.current.offsetHeight, at: e.timeStamp, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); sheet.current.style.transition = "none"; };
  const pull = (e: React.PointerEvent) => {
    const d = drag.current, el = sheet.current;
    if (!d.h || !el) return;
    if (Math.abs(e.clientY - d.y) > 6) d.moved = true;
    el.style.height = `${Math.max(60, d.h + d.y - e.clientY)}px`;
  };
  const release = (e: React.PointerEvent) => {
    const d = drag.current, el = sheet.current;
    if (!d.h || !el) return;
    const h = el.offsetHeight, room = el.closest<HTMLElement>(".explore")!.offsetHeight, speed = (d.y - e.clientY) / Math.max(1, e.timeStamp - d.at); // pixels per millisecond, up is positive
    el.style.transition = ""; el.style.height = ""; d.h = 0;
    if (!d.moved) return;
    const steps = ["low", "mid", "full"] as const, near = h < room * 0.28 ? 0 : h < room * 0.68 ? 1 : 2;
    setSnapTo(steps[Math.abs(speed) > 0.6 ? Math.max(0, Math.min(2, steps.indexOf(snapTo) + Math.sign(speed))) : near]);
  };

  // Distance from "Banilad" means little, but distance from you or an address you typed does.
  const label = f.area?.type === "circle" && !everywhere.some((a) => a.name === (f.area as any).label) && !places.some((p) => p.label === (f.area as any).label) ? f.area.label : undefined;
  const from = label === "You" ? "you" : label;
  const pay = f.kind === "work";
  const sorts: [Sort, string][] = [["match", "Best for you"], ["price_asc", pay ? "Lowest pay first" : "Cheapest first"], ["price_desc", pay ? "Highest pay first" : "Most expensive first"], ["rating", "Best rated"], ["distance", "Nearest"], ["newest", "Newest"]];
  const areaValue = f.area?.type === "circle" ? (everywhere.find((a) => a.name === (f.area as any).label)?.name ?? places.find((p) => p.label === (f.area as any).label)?.id ?? "other") : f.area ? "other" : "";
  const toggle = (key: "cuisines" | "stayTypes" | "jobTypes", v: string) => change({ [key]: f[key].includes(v) ? f[key].filter((x) => x !== v) : [...f[key], v] });
  const chips = (key: "cuisines" | "stayTypes" | "jobTypes", title: string, all: string[]) => (
    <fieldset className="checks"><legend>{title}</legend>{all.map((v) => <label key={v} className="chip"><input type="checkbox" checked={f[key].includes(v)} onChange={() => toggle(key, v)} />{v}</label>)}</fieldset>
  );
  const money = (v: string) => (v === "" ? null : Math.max(0, Math.round(+v)));
  const total = (found?.total ?? 0) + (found?.spotTotal ?? 0);

  // The places nobody posted about yet, from the big list.
  const rows = () => spots.length > 0 && <>
    {found?.instead && <p className="quiet">These hotels, pensions and apartments are close by. Dapit does not know their prices, so ask them.</p>}
    {list.length > 0 && !found?.lead && <h3 className="morehead">{found?.about ?? "More places"}</h3>}
    <ul className="items">{spots.map((s, i) => <SpotRow key={s.id ?? i} s={s} km={f.area?.type === "circle" ? kmBetween(f.area, s) : null} onOpen={openSpot} />)}</ul>
    <p className="quiet small">{found!.spotTotal > spots.length && `Showing ${spots.length} of ${found!.spotTotal.toLocaleString("en-PH")}. Move the map and press Search this area to see others. `}Places from Overture Maps and OpenStreetMap.</p>
  </>;

  return (
    <div className={`explore${open && !shut ? " open" : ""}`}>
      <h1 className="sr">{site.tagline}</h1>
      <MapView ref={map} bare label="Map of results" listings={busy ? [] : list} activeId={active ?? picked} onPick={pick} places={places} area={drawing ? null : f.area} drawing={drawing} start={places[0] ? { lat: places[0].lat, lng: places[0].lng, zoom: 14 } : { lat: 10.3125, lng: 123.9, zoom: 13.2 }} mood={mood} tall={tall} notes={notes} pad={pad}
        signs={signs} flow={flow} onMoved={() => { if (showNotes) loadNotes(); loadSigns(); }} atlas={!!atlas?.ready} hits={busy ? undefined : spots} chosen={busy ? null : spot ?? pointed} onSpot={busy ? undefined : (s) => openSpot(spots.find((x) => x.id === s.id) ?? s, false)} onPress={busy ? undefined : press}
        onDrag={() => { setWandered(true); setAsking(false); }} onNote={(id) => { setOpenNote(id); setPicked(null); setNoting(false); }}
        onTap={drawing ? (p) => setDrawing([...drawing, [p.lng, p.lat]].slice(-50) as [number, number][]) : noting === "tap" ? (p) => setNoting({ lat: p.lat, lng: p.lng }) : undefined} />

      <Karon onLive={setFlow} />

      {/* The ask bar. It is drawn inside the side of the jeepney (components/Header.tsx), and everything opens under it. */}
      {side && createPortal(<div className="console searchwrap" onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          const all = [...e.currentTarget.querySelectorAll<HTMLElement>(".ideas button, .board button, input")], i = all.indexOf(document.activeElement as HTMLElement);
          e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
        }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAsking(false); }}>
        {asking && text && hints && (
          <ul className="ideas">
            <li><button type="button" onClick={() => say(text)}><Search size={19} aria-hidden /><span>See all results for &quot;{text}&quot;</span></button></li>
            {hints.listings.map((l) => <li key={l.id}><button type="button" onClick={() => { openNext.current = l.id; say(l.title); }}><span className="disc eats"><KindIcon kind={l.kind} size={17} /></span><span><b>{l.title}</b><small>{l.what ?? kinds[l.kind].one}, {l.area}</small></span></button></li>)}
            {hints.spots.map((s) => <li key={s.id}><button type="button" onClick={() => { setText(s.name); openSpot(s); }}><span className={isEat(s) ? "disc eats" : "disc"}><GroupIcon group={s.group} size={17} /></span><span><b>{s.name}</b><small>{[s.type, whereIs(s)].filter(Boolean).join(", ")}</small></span></button></li>)}
            {hints.areas.map((a) => <li key={a.name}><button type="button" onClick={() => { setAsking(false); setText(a.name); sentence.current = ""; choose(a.name); }}><MapPin size={19} aria-hidden /><span><b>{a.name}</b><small>Everything in this area</small></span></button></li>)}
          </ul>
        )}
        {asking && !text && !hearing && (
          <div className="board">
            <p className="hello">{hello ? "Kumusta! What do you need?" : "What do you need?"}<button type="button" className="icon" aria-label="Close" onClick={() => setAsking(false)}><X size={22} /></button></p>
            <div className="big">{board.map(([word, k]) => <button key={k} type="button" onClick={() => { setAsking(false); setText(""); sentence.current = ""; refit.current = true; change({ ...noFilters, kind: k }); }}><span className="disc"><KindIcon kind={k} size={22} /></span>{word}</button>)}
              <button type="button" onClick={() => { setAsking(false); choose("me"); }}><span className="disc"><LocateFixed size={22} /></span>Near me</button></div>
            <div className="also">
              <button type="button" onClick={() => { setAsking(false); setPicked(null); leaveSpot(); setPopular(true); setFolded(false); }}><Star size={16} aria-hidden />Popular</button>
              {places.map((p) => <button key={p.id} type="button" onClick={() => { setAsking(false); choose(p.id); }}><MapPin size={16} aria-hidden />Near {p.label}</button>)}
              {quick.map((x) => <button key={x} type="button" onClick={() => say(x)}>{x}</button>)}
            </div>
            <h2>Or type it your way, in English or Bisaya</h2>
            <div className="tries">{examples.map((x) => <button key={x} type="button" onClick={() => say(x)}>{x}</button>)}</div>
          </div>
        )}
        <form className="ask" role="search" onSubmit={(e) => { e.preventDefault(); setAsking(false); (document.activeElement as HTMLElement | null)?.blur(); if (text.trim()) ask(text); }}>
          <label><input id="q" type="search" value={text} autoComplete="off" placeholder={hearing ? "Listening. Say what you need" : wide ? "Asa ta? Type a place or what you need" : "Asa ta? Type here"} onChange={(e) => type(e.target.value)} onFocus={() => setAsking(true)} onClick={() => setAsking(true)} aria-label="Search any place, or say what you need. For example: cheap ramen near IT Park" maxLength={120} enterKeyHint="search" />
          {(!home || popular || chosen || spot || text) && !hearing && <button type="button" className="icon" aria-label="Clear the search" onClick={() => { clear(); setPopular(false); setAsking(false); }}><X size={22} /></button>}</label>
          {text && !hearing ? <button type="submit" className="icon mic" aria-label="Search" title="Search"><Search size={24} /></button> : <button type="button" className="icon mic" aria-label="Talk" title="Press and say what you need" aria-pressed={hearing} onClick={speakIt}><Mic size={24} /></button>}
        </form>
      </div>, side)}

      <div className="overmap">
        {drawing ? (
          <div className="drawbar"><p>{drawing.length < 3 ? `Tap at least 3 corners around the area you want (${drawing.length} so far)` : "Tap more corners, or finish"}</p>
            {drawing.length > 0 && <button type="button" onClick={() => setDrawing(drawing.slice(0, -1))}>Undo</button>}
            <button type="button" className="strong" disabled={drawing.length < 3} onClick={finishDrawing}>Search this area</button>
            <button type="button" onClick={() => setDrawing(null)}>Cancel</button></div>
        ) : noting === "tap" ? <div className="drawbar"><p>Tap the exact spot on the map</p><button type="button" onClick={() => setNoting(false)}>Cancel</button></div>
          : showNotes && <button type="button" className="noteadd" onClick={() => { if (!signedIn) return setNote("Sign in first to add a note."); setOpenNote(null); setPicked(null); setNoting("tap"); }}><Plus size={17} aria-hidden />Add a note</button>}
        {wandered && !busy && <button type="button" className="here" onClick={searchHere}><Search size={16} aria-hidden />Search this area</button>}
      </div>

      {open && (
        <div className={`sheet ${snapTo}${shut ? " shut" : ""}`} ref={sheet}>
          <button type="button" className="handle" aria-label={snapTo === "low" ? "Show the list" : "Show more map"} onClick={() => { if (!drag.current.moved) setSnapTo(snapTo === "low" ? "mid" : "low"); }} onPointerDown={grab} onPointerMove={pull} onPointerUp={release} onPointerCancel={release}><i /></button>
          {filtering ? (
            <div className="panel" key="filters">
              <div className="paneltop"><h2>Filters</h2><button type="button" className="icon shutbtn" aria-label="Close filters" onClick={() => setFiltering(false)}><X size={22} /></button></div>
              <div className="filters">
                <label className="where"><span>Looking for</span><select aria-label="Looking for" value={f.kind} onChange={(e) => change({ ...noFilters, q: f.q, area: f.area, min: f.min, max: f.max, verified: f.verified, kind: e.target.value as Kind | "all" })}><option value="all">Anything</option>{kindList.map((k) => <option key={k} value={k}>{kinds[k].many[0].toUpperCase() + kinds[k].many.slice(1)}</option>)}</select></label>
                <label className="where"><span>Where</span>
                  <select aria-label="Where" value={areaValue} onChange={(e) => choose(e.target.value)}>
                    <option value="">All of Cebu</option>
                    {areaValue === "other" && <option value="other">{f.area?.type === "circle" ? f.area.label : f.area?.type === "shape" ? "The area you drew" : "What the map shows"}</option>}
                    <option value="me">Near me</option>
                    {places.length > 0 && <optgroup label="Your places">{places.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</optgroup>}
                    <optgroup label="Cebu City">{areas.map((a) => <option key={a.name}>{a.name}</option>)}</optgroup><optgroup label="Cities and towns">{[...towns].sort((a, b) => a.name.localeCompare(b.name)).map((a) => <option key={a.name}>{a.name}</option>)}</optgroup>
                  </select>
                </label>
                {f.area?.type === "circle" && (
                  <label className="slide"><span>Within <b>{f.area.km} km</b> of {f.area.label}</span>
                    <input type="range" min={0.3} max={8} step={0.1} value={f.area.km} onChange={(e) => { if (f.area?.type === "circle") change({ area: { ...f.area, km: Number(e.target.value) } }); }} onPointerUp={() => { if (f.area?.type === "circle") map.current?.fit(circle(f.area, f.area.km)); }} />
                  </label>
                )}
                <button type="button" className="btn ghost wideone" onClick={() => { setFiltering(false); setDrawing([]); }}><PenLine size={17} aria-hidden /> Draw an area on the map</button>
                <div className="amount" role="group" aria-label="Price">
                  <span>{f.kind === "all" ? "Price" : kinds[f.kind].price}</span>
                  <input type="number" min={0} inputMode="numeric" aria-label="Lowest" placeholder="From ₱" value={f.min ?? ""} onChange={(e) => change({ min: money(e.target.value) })} />
                  <input type="number" min={0} inputMode="numeric" aria-label="Highest" placeholder="To ₱" value={f.max ?? ""} onChange={(e) => change({ max: money(e.target.value) })} />
                </div>
                {pay && <p className="quiet amountnote">Hourly and daily pay is compared as an estimated month.</p>}
                <div className="morefilters">
                  {f.kind === "eat" && chips("cuisines", "Cuisine", cuisines)}
                  {f.kind === "stay" && <>{chips("stayTypes", "Type", stayTypes)}
                    <label className="where"><span>Open to</span><select aria-label="Open to" value={f.who} onChange={(e) => change({ who: e.target.value })}><option value="">No preference</option><option value="women">Women</option><option value="men">Men</option></select></label>
                    <label className="tick"><input type="checkbox" checked={f.furnished} onChange={(e) => change({ furnished: e.target.checked })} /><span>Furnished</span></label></>}
                  {pay && <>{chips("jobTypes", "Job type", jobTypes)}
                    <label className="where"><span>Work place</span><select aria-label="Work place" value={f.setup} onChange={(e) => change({ setup: e.target.value })}><option value="">Any</option>{setups.map((s) => <option key={s}>{s}</option>)}</select></label></>}
                  {!pay && <label className="where"><span>Rating</span><select aria-label="Rating" value={f.rating} onChange={(e) => change({ rating: +e.target.value })}><option value={0}>Any</option><option value={3}>3 stars and up</option><option value={4}>4 stars and up</option><option value={5}>5 stars only</option></select></label>}
                  <label className="tick"><input type="checkbox" checked={f.verified} onChange={(e) => change({ verified: e.target.checked })} /><span>Verified people only</span></label>
                </div>
              </div>
              <div className="panelfoot"><button type="button" className="link" onClick={clear}>Clear all</button><button type="button" className="btn" onClick={() => setFiltering(false)}>{home || !found ? "Done" : `Show ${total.toLocaleString("en-PH")}`}</button></div>
            </div>
          ) : spot ? <SpotCard key={spot.id ?? `${spot.lat},${spot.lng}`} s={spot} listing={twin} signedIn={signedIn} onBack={leaveSpot} onAround={(k) => { const s = spot; setText(""); sentence.current = ""; history.replaceState(history.state, "", "/"); around(s.lat, s.lng, 1.5, s.name === "Dropped pin" ? "your pin" : s.name, false, { ...noFilters, kind: k }); }} />
          : chosen ? <PlaceCard key={chosen.id} l={chosen} onBack={close} /> : (
            <div className="panel" key="list">
              {home ? <div className="paneltop"><h2>Where people go in Cebu</h2></div> : (
                <div className="paneltop">
                  <h2 role="status">{failed ? "Something went wrong" : !found ? "Looking" : headline(f, found, total)}</h2>
                  <button type="button" className="icon shutbtn" aria-label="Alert me about new ones" title="Alert me about new ones" onClick={alertMe}><Bell size={20} /></button>
                  <div className="partrow pills">
                    {parts.map((p) => <button key={p.key} type="button" className="part" aria-label={`Remove ${p.text}`} onClick={() => { setText(""); sentence.current = ""; refit.current = true; change(p.without); }}>{p.text}<X size={14} aria-hidden /></button>)}
                    <button type="button" aria-expanded={filtering} onClick={() => { setPicked(null); setSpot(null); setFolded(false); setFiltering(!filtering); }}><SlidersHorizontal size={15} aria-hidden />Filters</button>
                    {list.length > 1 && <select aria-label="Sort by" value={f.sort} onChange={(e) => change({ sort: e.target.value as Sort })}>{sorts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}
                  </div>
                </div>
              )}
              {failed && <div className="blank"><p>The list could not load. Check your connection.</p><button type="button" className="btn" onClick={() => location.reload()}>Try again</button></div>}
              {(home ? !shelves : !found) && !failed && <Loading />}
              {!failed && !home && found && !loading && !list.length && !spots.length && (
                <div className="blank"><p>{f.kind === "all" || f.kind === "eat" || f.kind === "spot" ? "Try fewer words, or a wider area." : "Dapit is new, so this is still empty. Press the bell and you hear about the first one, or post one yourself."}</p>
                  {f.area?.type === "circle" && f.area.km < 20 && <button type="button" className="btn" onClick={() => { if (f.area?.type !== "circle") return; refit.current = true; change({ area: { ...f.area, km: Math.min(25, Math.round(f.area.km * 25) / 10) } }); }}>Look further out</button>}
                  <Link className="btn ghost" href={f.kind === "all" ? "/post" : `/post?kind=${f.kind}`}>Post one</Link></div>
              )}
              {found?.lead && !home && !loading && rows()}
              {found?.lead && list.length > 0 && <h3 className="morehead">Posted by people</h3>}
              <ul className={loading ? "items faded" : "items"} key={home ? "home" : f.kind}>{list.slice(0, home ? 14 : shown).map((l) => <ListingRow key={l.id} l={home && l.why ? { ...l, match: { score: 0, reasons: [l.why] } } : l} from={from} active={l.id === picked} onHover={setActive} onOpen={pick} />)}</ul>
              {!home && list.length > shown && <button type="button" className="btn ghost wide" onClick={() => setShown(shown + 30)}>Show more</button>}
              {!found?.lead && !home && !loading && list.length <= shown && rows()}
              <footer className="foot"><Link href="/safety">Staying safe</Link><Link href="/how">How to post</Link></footer>
            </div>
          )}
        </div>
      )}
      {open && <button type="button" className={shut ? "fold up" : "fold"} onClick={() => setFolded(!folded)}><ChevronLeft size={18} aria-hidden />{shut ? "Show the panel" : "Hide the panel"}</button>}

      <div className="controls">
        <div className="layerwrap">
          {layers && (
            <div className="layers">
              <div className="looks" role="group" aria-label="Map look">{([["day", "Light"], ["night", "Dark"]] as const).map(([m, t]) => <button key={m} type="button" className={m} aria-pressed={mood === m} onClick={() => { setMood(m); remember("map", m === "night" ? "dark" : "light"); }}><i aria-hidden />{t}</button>)}</div>
              <label className="switch">3D buildings<input type="checkbox" checked={tall} onChange={(e) => setTall(e.target.checked)} /></label>
              <label className="switch">Street notes<input type="checkbox" checked={showNotes} onChange={(e) => setShowNotes(e.target.checked)} /></label>
            </div>
          )}
          <button type="button" aria-expanded={layers} onClick={() => setLayers(!layers)}><Layers size={22} aria-hidden />Map look</button>
        </div>
        <button type="button" onClick={() => locate((p) => map.current?.fly(p, 15.5, 1.2))}><LocateFixed size={22} aria-hidden />Find me</button>
        <div className="zoom"><button type="button" aria-label="Zoom in" onClick={() => map.current?.zoom(1)}><Plus size={20} /></button><button type="button" aria-label="Zoom out" onClick={() => map.current?.zoom(-1)}><Minus size={20} /></button></div>
      </div>
      {typeof noting === "object" && <NoteForm at={noting} onClose={() => setNoting(false)} onDone={(t) => { setNoting(false); setNote(t); loadNotes(); }} />}
      {openNote && notes.some((n) => n.id === openNote) && <NoteCard key={openNote} note={notes.find((n) => n.id === openNote)!} signedIn={signedIn} onClose={() => setOpenNote(null)} onGone={() => { setOpenNote(null); loadNotes(); }} />}
      {atlas && !atlas.ready && !note && (atlas.done != null || atlas.error) && <p className="maptoast loadbar" role="status">{atlas.done != null ? <><span>{atlas.text ?? "Getting every place in Cebu"}</span><i><b style={{ width: `${Math.round(atlas.done * 100)}%` }} /></i></> : <span>Dapit could not download the list of places. It will try again.</span>}</p>}
      {note && <p className="maptoast" role="status">{note}</p>}
    </div>
  );
}
