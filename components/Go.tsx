"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, ArrowLeft, ArrowRight, ArrowUp, Check, ArrowUpLeft, ArrowUpRight, Bike, Car, CornerUpLeft, CornerUpRight, FastForward, Flag, Footprints, LocateFixed, Mic, Navigation, Play, RotateCw, Send, TriangleAlert, Undo2, Volume2, VolumeX, X } from "lucide-react";
import { End, findStreet, whereAmI, type Spot } from "./End";
import { clock } from "./Karon";
import { lasting, Leave } from "./Leave";
import { MapView, roadIcons, type MapHandle, type Mark } from "./MapView";
import { Strip } from "./Strip";
import { Loading } from "./ui";
import { peso } from "@/lib/format";
import { kmBetween, type Point } from "@/lib/geo";
import { lengthOf, pointAt, snap, type Lang, type Mode, type Trip } from "@/lib/nav";
import { fareFor } from "@/lib/plan";
import { everywhere as areas, site } from "@/lib/site";
import type { Light, Mood } from "@/lib/mapStyle";
import type { Ride } from "@/lib/scene";
import { moodNow, sunAt } from "@/lib/sky";
import { canListen, listen, type Ears } from "@/lib/listen";
import { Speaker } from "@/lib/speaker";
import type { Place } from "@/lib/types";

type Phase = "setup" | "live" | "demo" | "done";
const Motor = (p: { size?: number }) => <svg viewBox="0 0 24 24" width={p.size} height={p.size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="5" cy="16.5" r="3.2" /><circle cx="19" cy="16.5" r="3.2" /><path d="M8.2 16.5h5.3l3.2-6.6M14 6.5h2.2l2.8 6.8M5 13.3l2-2.8h7.6M4 10.5h3.5" /></svg>;
const modes: { id: Mode; label: string; Icon: any }[] = [{ id: "car", label: "Car", Icon: Car }, { id: "motor", label: "Motor", Icon: Motor }, { id: "bike", label: "Bike", Icon: Bike }, { id: "foot", label: "Walk", Icon: Footprints }];
const roadKinds = [["traffic", "Traffic"], ["flood", "Flood"], ["crash", "Accident"], ["closed", "Closed road"], ["works", "Road works"]] as const;
const arrows: Record<string, typeof Car> = { left: CornerUpLeft, right: CornerUpRight, "slight left": ArrowUpLeft, "slight right": ArrowUpRight, "sharp left": ArrowLeft, "sharp right": ArrowRight, uturn: Undo2, roundabout: RotateCw, straight: ArrowUp };
const far = (n: number) => (n >= 950 ? `${(n / 1000).toFixed(1)} km` : `${n < 100 ? Math.max(0, Math.round(n / 10) * 10) : Math.round(n / 50) * 50} m`);

export function Go({ to: start, places }: { to: Spot | null; places: Place[] }) {
  const [from, setFrom] = useState<Spot | null>(null), [to, setTo] = useState<Spot | null>(start);
  const [mode, setMode] = useState<Mode>("car"), [lang, setLang] = useState<Lang>("en");
  const [trip, setTrip] = useState<Trip | null>(null), [phase, setPhase] = useState<Phase>("setup");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [tapping, setTapping] = useState<"from" | "to" | null>(null);
  const [mood, setMood] = useState<Mood>("day"), [muted, setMuted] = useState(false), [talking, setTalking] = useState(false), [follow, setFollow] = useState(true);
  const [who, setWho] = useState<"her" | "him">("her"), [own, setOwn] = useState<{ ai: boolean; done?: number; error?: string; voices?: boolean } | null>(null);
  const [ride, setRide] = useState<"jeepney" | "car">("jeepney"), [light, setLight] = useState<Light>("day"), [telling, setTelling] = useState(false), [told, setTold] = useState(""), [passedBy, setPassedBy] = useState<string[]>([]);
  const [talk, setTalk] = useState<{ open: boolean; ears: boolean; words: string; note: string }>({ open: false, ears: false, words: "", note: "" });
  const ears = useRef<Ears | null>(null);
  const [now, setNow] = useState<{ along: number; caption: string; turn: number; asked?: string; speed?: number }>({ along: 0, caption: "", turn: 0 }), [gps, setGps] = useState("");
  const map = useRef<MapHandle>(null), voice = useRef<Speaker | null>(null);
  // Things that change many times a second live here, so React does not redraw the page each time.
  const live = useRef({ along: 0, target: 0, speed: 0, bearing: 0, cam: 0, said: new Set<number>(), total: 0, off: 0, again: { say: "", sig: "" as string | undefined }, lastRoute: 0, talking: false, follow: true, raw: null as Point | null, away: 0, hold: false, answering: false, lang: "en" as Lang });

  useEffect(() => {
    const v = (voice.current = new Speaker());
    v.onTalk = (t) => { live.current.talking = t; if (!t) live.current.answering = false; setTalking(t); };
    if ("speechSynthesis" in window) speechSynthesis.getVoices(); // starts loading the list
    setMood(moodNow());
    // The light in the driving view follows the real sun over Cebu.
    const up = sunAt(Date.now()).up, want = new URLSearchParams(location.search).get("light"); // ?light=dusk in the address shows another time of day
    setLight(want === "day" || want === "dusk" || want === "night" ? want : up > 7 ? "day" : up > -5 ? "dusk" : "night");
    try { if (localStorage.getItem("ride") === "car") setRide("car"); } catch {}
    try { if (localStorage.getItem("golang") === "bis") setLang("bis"); if (localStorage.getItem("dapi") === "him") { setWho("him"); v.who = "him"; } } catch {}
    // Dapi's own voice is downloaded once. Until it is here, the browser's voice helps out.
    let on = true, t: ReturnType<typeof setTimeout>;
    const look = () => fetch("/api/voice").then((r) => r.json()).then((s) => { if (!on) return; setOwn(s); v.ai = s.ai; if (!s.ai && s.voices) t = setTimeout(look, s.error ? 20_000 : 1500); }).catch(() => { if (on) t = setTimeout(look, 8000); });
    look();
    return () => { on = false; clearTimeout(t); v.stop(); ears.current?.stop(); };
  }, []);
  const pickLang = (l: Lang) => { setLang(l); try { localStorage.setItem("golang", l); } catch {} };

  const pickWho = (w: "her" | "him") => { setWho(w); if (voice.current) voice.current.who = w; try { localStorage.setItem("dapi", w); } catch {} };
  // Make the first sentences while you are still looking at the route.
  useEffect(() => { if (own?.ai && trip && phase === "setup" && voice.current && live.current.lang === lang) { voice.current.lang = lang; voice.current.prepare([trip.cues[0], trip.cues.find((c) => c.kind === "ready") ?? trip.cues[1], trip.cues[1]]); } }, [own?.ai, trip, phase, who, lang]);

  /* ---- 1. Choose where ---- */
  async function choose(which: "from" | "to", value: string) {
    const set = which === "from" ? setFrom : setTo;
    setError("");
    if (value === "tap") return setTapping(which);
    if (value === "me") { setBusy(true); try { set(await whereAmI()); } catch (e) { setError((e as Error).message); } setBusy(false); return; }
    const p = places.find((x) => x.id === value), a = areas.find((x) => x.name === value);
    if (p) set({ lat: p.lat, lng: p.lng, name: p.label });
    if (a) set({ lat: a.lat, lng: a.lng, name: a.name });
  }
  async function find(which: "from" | "to", text: string) {
    setBusy(true); setError("");
    try { (which === "from" ? setFrom : setTo)(await findStreet(text)); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  /* ---- 2. Ask for the way ---- */
  const ask = useCallback(async (a: Spot, b: Spot) => {
    const r = await fetch("/api/route", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from: { lat: a.lat, lng: a.lng }, to: { lat: b.lat, lng: b.lng }, name: b.name, mode, lang }) }).then((x) => x.json()).catch(() => ({ error: "No connection. Check your internet and try again." }));
    if (r.error) throw new Error(r.error);
    if (voice.current) { voice.current.ai ||= r.ai; voice.current.lang = lang; }
    live.current.again = r.again; live.current.lang = lang;
    live.current.total = lengthOf(r.trip.line);
    live.current.lastRoute = Date.now();
    return r.trip as Trip;
  }, [mode, lang]);
  useEffect(() => {
    if (!from || !to || phase !== "setup") return;
    let old = false;
    setBusy(true); setError(""); setTrip(null); map.current?.route(null);
    ask(from, to).then((t) => {
      if (old) return;
      setTrip(t); setBusy(false);
      map.current?.route(t.line, t.levels, t.turns); map.current?.fit(t.line);
    }).catch((e) => { if (!old) { setError(e.message); setBusy(false); } });
    return () => { old = true; };
  }, [from, to, ask]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- 3. Drive ---- */
  const speakUpTo = useCallback((t: Trip, along: number) => {
    const s = live.current;
    // You are asking something. Dapi waits, unless the turn is right now.
    if ((s.hold || s.answering) && !t.cues.some((c, i) => c.at <= along && !s.said.has(i) && c.kind === "now")) return;
    if (s.hold) { ears.current?.stop(); s.hold = false; setTalk({ open: false, ears: false, words: "", note: "" }); }
    const due = t.cues.map((c, i) => ({ c, i })).filter(({ c, i }) => c.at <= along && !s.said.has(i));
    if (!due.length) return;
    due.forEach(({ i }) => s.said.add(i));
    const { c, i } = due.at(-1)!; // after a jump, only the newest sentence still matters
    voice.current?.say(c);
    voice.current?.prepare(t.cues.slice(i + 1, i + 4));
    setNow((n) => ({ ...n, caption: c.say, asked: undefined }));
  }, []);
  function begin(kind: "live" | "demo") {
    if (!trip) return;
    voice.current?.unlock();
    Object.assign(live.current, { hold: false, answering: false, away: 0, along: 0, target: 0, speed: 0, off: 0, said: new Set(), follow: true, raw: null, bearing: pointAt(trip.line, 1).bearing, cam: pointAt(trip.line, 1).bearing });
    // A real trip counts for "Where people go". A preview does not.
    if (kind === "live" && to?.id) fetch("/api/pulse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: to.id, what: "trips" }) }).catch(() => {});
    setFollow(true); setGps(kind === "live" ? "Finding you" : ""); setNow({ along: 0, caption: "", turn: 0 }); setPhase(kind);
  }
  const finish = useCallback(() => { voice.current?.stop(); ears.current?.stop(); live.current.hold = false; setTalk({ open: false, ears: false, words: "", note: "" }); map.current?.ride(null); map.current?.passed(0); setPhase("setup"); setTimeout(() => { if (trip) map.current?.fit(trip.line); }, 60); }, [trip]);

  // The heartbeat: about 60 times a second it moves the jeepney, the camera and the voice.
  useEffect(() => {
    if (!trip || (phase !== "live" && phase !== "demo")) return;
    let raf = 0, last = performance.now(), shown = 0;
    const s = live.current, base = { car: 11, motor: 12, bike: 6, foot: 3 }[mode], rush = { car: 46, motor: 48, bike: 26, foot: 14 }[mode];
    const beat = (t: number) => {
      raf = requestAnimationFrame(beat);
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      if (phase === "demo") {
        // The preview hurries on empty stretches and slows down when Dapi speaks or a turn is close.
        const next = trip.cues.find((c, i) => !s.said.has(i))?.at ?? s.total, turn = trip.turns.find((x) => x.at > s.along - 5)?.at ?? s.total;
        const slow = s.talking || turn - s.along < 45 || next - s.along < 25;
        s.speed += ((slow ? base : rush) - s.speed) * Math.min(1, dt * 1.8);
        if (s.hold || s.answering) s.speed = 0; // the preview waits while you talk
        s.along = Math.min(s.total, s.along + s.speed * dt);
      } else s.along += (s.target - s.along) * Math.min(1, dt * 2);
      const p = s.raw ?? pointAt(trip.line, s.along), ahead = pointAt(trip.line, Math.min(s.total, s.along + 14)).bearing;
      s.bearing += (((ahead - s.bearing + 540) % 360) - 180) * Math.min(1, dt * 6);
      s.cam += (((ahead - s.cam + 540) % 360) - 180) * Math.min(1, dt * 1.7);
      map.current?.ride({ lat: p.lat, lng: p.lng, bearing: s.bearing, along: s.along, speed: s.speed });
      if (s.follow) map.current?.camera({ lat: p.lat, lng: p.lng, zoom: mode === "foot" ? 21.2 : 20.75 - Math.min(0.5, s.speed / 80), pitch: 71, bearing: s.cam });
      speakUpTo(trip, s.along);
      if (t - shown > 180) {
        shown = t; map.current?.passed(s.along);
        const i = trip.turns.findIndex((x) => x.at > s.along - 6);
        setNow((n) => ({ ...n, along: s.along, speed: s.speed, turn: i < 0 ? trip.turns.length : i }));
      }
      if (s.total - s.along < (phase === "live" ? 18 : 1) && !s.talking) { cancelAnimationFrame(raf); setPhase("done"); }
    };
    raf = requestAnimationFrame(beat);
    return () => cancelAnimationFrame(raf);
  }, [phase, trip, mode, speakUpTo]);

  // Real trips: listen to the GPS.
  useEffect(() => {
    if (phase !== "live" || !trip || !to) return;
    const s = live.current;
    let gone = false, lock: any = null;
    const awake = () => { if (!document.hidden) (navigator as any).wakeLock?.request("screen").then((l: any) => { if (gone) l.release(); else lock = l; }).catch(() => {}); };
    awake(); document.addEventListener("visibilitychange", awake); // keeps the screen on
    const id = navigator.geolocation.watchPosition((g) => {
      const here = { lat: g.coords.latitude, lng: g.coords.longitude }, loose = g.coords.accuracy;
      if (loose > 120) return setGps("The GPS signal is weak");
      setGps(""); s.speed = g.coords.speed ?? 0;
      // Look near where we were first. Only if that fails, look at the whole route.
      let hit = snap(trip.line, here, s.target - 15, s.target + 500);
      if (hit.off > 25) { const back = snap(trip.line, here, s.target - 80, s.target + 500); if (back.off < hit.off - 15) hit = back; }
      if (hit.off > 60) { const all = snap(trip.line, here); if (all.off < 35) hit = all; }
      const limit = Math.max(45, loose * 1.4);
      // Close to the end point counts as arrived, even when the route passes the same street twice.
      const [ex, ey] = trip.line.at(-1)!;
      if (s.total - hit.along < 220 && kmBetween(here, { lng: ex, lat: ey }) * 1000 < Math.max(18, Math.min(35, loose))) { s.off = s.away = 0; s.raw = null; s.target = s.total; return; }
      if (hit.off < limit) { s.off = s.away = 0; s.raw = null; s.target = hit.along; return; }
      s.raw = here; s.off++; s.away = hit.off;
      if (s.off >= 4 && Date.now() - s.lastRoute > 15_000) {
        s.lastRoute = Date.now(); setGps("Finding another way");
        ask({ ...here, name: "", me: true }, to).then((t) => {
          if (gone) return;
          Object.assign(s, { along: 0, target: 0, off: 0, away: 0, raw: null, said: new Set([0]) });
          setGps(""); setTrip(t); map.current?.route(t.line, t.levels, t.turns);
          voice.current?.say(s.again); setNow({ along: 0, caption: s.again.say, turn: 0 });
        }).catch(() => setGps("You left the route. Trying again soon."));
      }
    }, (e) => setGps(e.code === 1 ? "Location is turned off for this site. Allow it in your browser." : "Waiting for a GPS signal"), { enableHighAccuracy: true, maximumAge: 1000, timeout: 20_000 });
    return () => { gone = true; navigator.geolocation.clearWatch(id); document.removeEventListener("visibilitychange", awake); lock?.release?.().catch?.(() => {}); };
  }, [phase, trip, to, ask]);

  /* ---- Road reports ---- */
  useEffect(() => { if (told) { const t = setTimeout(() => setTold(""), 4500); return () => clearTimeout(t); } }, [told]);
  async function tell(kind: string) {
    setTelling(false);
    if (phase === "demo") return setTold("Reports work on a real trip, so nobody gets a false alarm.");
    const s = live.current, p = s.raw ?? (trip ? pointAt(trip.line, s.along) : null); if (!p) return;
    const r = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, lat: p.lat, lng: p.lng }) }).then((x) => x.json()).catch(() => ({ error: "No connection. Try again." }));
    setTold(r.error ?? "Salamat! Others will see it now.");
  }
  const behind = phase === "live" ? trip?.road.find((r) => now.along > r.at + 30 && now.along < r.at + 500 && !passedBy.includes(r.id)) : undefined;
  const still = (yes: boolean) => { if (!behind) return; setPassedBy([...passedBy, behind.id]); fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: behind.id, still: yes }) }).catch(() => {}); };
  // The preview may jump to just before the next turn.
  function skip() {
    const s = live.current, t = trip; if (!t) return;
    const next = t.turns.find((x) => x.at > s.along + 260), to = next ? next.at - 230 : Math.max(s.along, s.total - 200);
    t.cues.forEach((c, i) => { if (c.at < to - 40) s.said.add(i); }); s.along = to; s.speed = 8; voice.current?.stop();
  }

  /* ---- 4. Talk back ---- */
  const quiet = () => { ears.current?.stop(); ears.current = null; live.current.hold = false; setTalk({ open: false, ears: false, words: "", note: "" }); };
  function openEars() {
    voice.current?.unlock(); voice.current?.stop(); live.current.hold = true;
    if (!canListen()) return setTalk({ open: true, ears: false, words: "", note: "This browser cannot listen. Type your question, or open Dapit in Chrome or Edge." });
    setTalk({ open: true, ears: true, words: "", note: "" });
    ears.current = listen(lang, {
      words: (w) => setTalk((t) => ({ ...t, words: w })),
      end: (w) => question(w),
      fail: (why) => setTalk((t) => (t.open ? { ...t, ears: false, note: { blocked: "The microphone is off for this site. Allow it in your browser, or type here.", silent: "I didn't hear anything. Press the microphone to try again, or type here.", offline: "Listening needs internet. You can type here." }[why] } : t)),
    });
  }
  async function question(text: string) {
    const s = live.current, t = trip;
    if (!t || !to || !text.trim()) return;
    ears.current?.stop(); setTalk({ open: true, ears: false, words: text, note: "One moment" });
    // Only the road around you is sent: a little behind, and three kilometers ahead.
    const from = Math.max(0, s.along - 150), until = Math.min(s.total, s.along + 3000), a = pointAt(t.line, from), b = pointAt(t.line, until), share = 1 - s.along / Math.max(1, s.total);
    const near: [number, number][] = [[a.lng, a.lat], ...t.line.slice(a.index, b.index), [b.lng, b.lat]];
    const slow = t.levels.find((l) => l.level && l.to > s.along + 30), jam = slow ? { at: Math.max(0, slow.from - s.along), meters: slow.to - Math.max(slow.from, s.along), heavy: slow.level === 2 } : null;
    const r = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang, mode, to: to.name, line: near.slice(0, 700), me: s.along - from, off: s.away, jam, door: t.arriveSide, road: t.turns.filter((x) => x.at <= s.along).at(-1)?.onto ?? "", left: { meters: s.total - s.along, seconds: t.seconds * share }, turns: t.turns.filter((x) => x.at > s.along - 25).slice(0, 12).map((x) => ({ ...x, at: x.at - from })) }) }).then((x) => x.json()).catch(() => ({ error: "No connection. Try again." }));
    if (!r.say) return setTalk({ open: true, ears: false, words: text, note: r.error ?? "That did not work. Try again." });
    s.hold = false; setTalk({ open: false, ears: false, words: text, note: "" });
    voice.current?.say(r); s.answering = !muted; setNow((n) => ({ ...n, caption: r.say, asked: text }));
  }

  const driving = phase === "live" || phase === "demo";
  const turn = trip?.turns[now.turn], look = driving ? turn?.landmark : null;
  const marks = useMemo<Mark[]>(() => [
    ...(from && !driving ? [{ id: "a", lat: from.lat, lng: from.lng, text: from.me ? "You" : from.name, tone: "start" as const }] : []),
    ...(to ? [{ id: "b", lat: to.lat, lng: to.lng, text: to.name, tone: "end" as const }] : []),
    ...(look ? [{ id: "l", lat: look.lat, lng: look.lng, text: look.name, tone: "look" as const }] : []),
  ], [from, to, driving, look]);
  const [wide, setWide] = useState(true);
  useEffect(() => { const q = window.matchMedia("(min-width: 821px)"), f = () => setWide(q.matches); f(); q.addEventListener("change", f); return () => q.removeEventListener("change", f); }, []);
  const pad = useMemo(() => (driving || phase === "done" ? {} : wide ? { left: 544 } : { top: 130, bottom: Math.round(innerHeight * 0.56) }), [driving, phase, wide]);
  const drive = useMemo(() => (driving ? { light, ride: (mode === "car" ? ride : mode) as Ride } : null), [driving, light, ride, mode]);
  const left = Math.max(0, live.current.total - now.along), share = live.current.total ? left / live.current.total : 1, stay = (trip?.seconds ?? 0) * share;
  const heavy = trip ? trip.levels.filter((l) => l.level === 2).reduce((n, l) => n + l.to - l.from, 0) : 0, lost = trip ? trip.seconds - trip.leave.reduce((n, x) => Math.min(n, x.seconds), trip.seconds) : 0;
  const soon = trip?.road.find((r) => r.at > now.along && r.at - now.along < 1500);
  const Arrow = turn ? arrows[turn.turn] ?? ArrowUp : Flag;

  return (
    <div className={`go on-${phase}${follow ? " following" : ""}`}>
      <MapView ref={map} label="Map with your route" mood={mood} drive={drive} atlas={driving} signs={trip?.road} marks={marks} pad={pad} onDrag={() => { if (driving) { live.current.follow = false; setFollow(false); } }}
        start={start ? { ...start, zoom: 14 } : { ...site.center, zoom: 13 }}
        onTap={tapping ? (p) => { (tapping === "from" ? setFrom : setTo)({ lat: p.lat, lng: p.lng, name: "Chosen spot" }); setTapping(null); } : undefined} />
      {tapping && <p className="tapnote">Tap the map to choose {tapping === "from" ? "where you start" : "where you are going"} <button type="button" className="link" onClick={() => setTapping(null)}>Cancel</button></p>}

      {phase === "setup" && !tapping && (
        <section className="goask" aria-label="Plan a trip">
          <h1>Asa ta?</h1>
          <div className="ends">
            <End which="from" label="From" spot={from} places={places} onChoose={choose} onFind={find} onSpot={(s) => { setError(""); setFrom(s); }} />
            <End which="to" label="To" spot={to} places={places} onChoose={choose} onFind={find} onSpot={(s) => { setError(""); setTo(s); }} />
            <button type="button" className="swap icon" aria-label="Swap start and end" onClick={() => { setFrom(to); setTo(from); }}><ArrowDownUp size={20} /></button>
          </div>
          <div className="modes" role="group" aria-label="How are you going?">{modes.map(({ id, label, Icon }) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}><Icon size={22} />{label}</button>)}</div>
          {error && <p className="bad" role="alert">{error}</p>}
          {busy && <Loading rows={3} text="Looking for the way, the traffic and the landmarks" />}
          {!from && !busy && <button type="button" className="btn wide" onClick={() => choose("from", "me")}><LocateFixed size={19} aria-hidden /> Start from where I am</button>}
          {trip && to && !busy && (
            <div className="found">
              <div className="eta"><p><b>{lasting(trip.seconds)}</b><span>{far(trip.meters)}, there by {clock(Date.now() + trip.seconds * 1000)}</span></p>
                {mode !== "foot" && mode !== "bike" && <p className="why"><i className={`lights l${heavy > trip.meters * 0.25 ? 2 : lost > 240 || heavy ? 1 : 0}`} />{trip.live ? "With live traffic" : lost > 240 ? `Usually ${lasting(lost)} slower at this hour` : "The roads are usually clear at this hour"}{trip.rain ? ", and it is raining" : ""}</p>}</div>
              <div className="gobuttons"><button type="button" className="btn big" onClick={() => begin("live")}><Navigation size={20} aria-hidden /> Start</button><button type="button" className="btn ghost big" onClick={() => begin("demo")}><Play size={20} aria-hidden /> Preview</button></div>
              {trip.road.map((r) => <p key={r.id} className="heads"><svg viewBox="0 0 24 24" className={`roadsign ${r.kind}`} aria-hidden><path d={roadIcons[r.kind]} /></svg><span><b>{roadKinds.find(([k]) => k === r.kind)?.[1]}</b>, {far(r.at)} from the start. {r.yes > 1 ? `${r.yes} people said so` : "One person said so"}, {r.minutes < 1 ? "just now" : `${lasting(r.minutes * 60)} ago`}.</span></p>)}
              {to.rough && <p className="quiet">The owner hides the exact address, so this brings you close. Ask for the address in chat.</p>}
              {mode !== "foot" && mode !== "bike" && <Leave key={trip.seconds} trip={trip} />}
              {mode === "car" && trip.meters > 700 && trip.meters < 15_000 && <p className="quiet small">By jeepney this is about {peso(fareFor(trip.meters / 1000))}, if one route covers it.</p>}
              <details className="fold2"><summary>Dapi&apos;s voice<span>{who === "her" ? "Ate" : "Kuya"}, {lang === "en" ? "English" : "Bisaya"}</span></summary>
                <div className="speech">
                  <div role="group" aria-label="Voice">{([["her", "Ate"], ["him", "Kuya"]] as const).map(([w, t]) => <button key={w} type="button" aria-pressed={who === w} title={w === "her" ? "A woman's voice" : "A man's voice"} onClick={() => pickWho(w)}>{t}</button>)}</div>
                  <div role="group" aria-label="Language">{([["en", "English"], ["bis", "Bisaya"]] as const).map(([l, t]) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => pickLang(l)}>{t}</button>)}</div>
                  <button type="button" className="link" onClick={() => { voice.current?.unlock(); voice.current?.say(trip.cues.find((c) => c.kind === "ready") ?? trip.cues[0]); }}><Volume2 size={17} aria-hidden /> Listen</button></div>
                {own?.voices && !own.ai && <p className="quiet small" role="status">{own.error ? "Dapi's own voice could not start, so your browser's voice is used. It will try again." : own.done != null ? `Getting Dapi's own voice, ${Math.round(own.done * 100)}%. This happens once.` : "Waking up Dapi's own voice."}</p>}
              </details>
              {mode === "car" && <details className="fold2"><summary>Your vehicle<span>{ride === "jeepney" ? "Jeepney" : "Car"}</span></summary><div className="speech"><div role="group" aria-label="Vehicle">{([["jeepney", "Jeepney"], ["car", "Car"]] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={ride === v} onClick={() => { setRide(v); try { localStorage.setItem("ride", v); } catch {} }}>{t}</button>)}</div></div></details>}
              <details className="fold2"><summary>Every turn<span>{trip.turns.length}</span></summary>
                <ol className="turns">{trip.turns.map((t, i) => { const A = arrows[t.turn] ?? ArrowUp; return <li key={i}><A size={24} aria-hidden /><span><b>{t.short}</b>{t.landmark && t.onto && <small>{lang === "en" ? "onto" : "sa"} {t.onto}</small>}</span><small>{far(t.at - (trip.turns[i - 1]?.at ?? 0))}</small></li>; })}
                  <li><Flag size={24} aria-hidden /><span><b>{to.name}</b>{trip.arriveSide && <small>{lang === "en" ? `On your ${trip.arriveSide}` : `Sa imong ${trip.arriveSide === "left" ? "wala" : "tuo"}`}</small>}</span></li></ol></details>
              <p className="quiet small">{trip.live ? "Live traffic by TomTom. " : "Times are based on how busy these roads usually are. "}OpenStreetMap&apos;s free route service gets your start and end to find the way. We do not keep them.</p>
            </div>
          )}
        </section>
      )}

      {driving && trip && to && (
        <>
          {trip.rain && <div className="rain" aria-hidden />}
          <section className="nextboard" aria-live="off">
            <span className="bigarrow" key={now.turn}><Arrow size={54} strokeWidth={2.6} aria-hidden /></span>
            <div key={"t" + now.turn}><p className="dist">{far((turn?.at ?? live.current.total) - now.along)}</p><p className="what">{turn ? turn.short : to.name}</p>{turn?.landmark && <p className="lookfor">Look {turn.landmark.side} for <b>{turn.landmark.name}</b></p>}</div>
          </section>
          {(gps || told || soon || phase === "demo") && <p className={soon && !gps && !told ? "gps alert" : "gps"}>{gps || told || (soon ? `${roadKinds.find(([k]) => k === soon.kind)?.[1]} in ${far(soon.at - now.along)}` : "Preview. The other cars show how busy it usually is.")}</p>}
          {behind && <div className="stillthere"><p>Is it still there? <b>{roadKinds.find(([k]) => k === behind.kind)?.[1]}</b></p><button type="button" onClick={() => still(true)}>Yes</button><button type="button" onClick={() => still(false)}>No, it is gone</button></div>}
          <Strip trip={trip} along={now.along} total={live.current.total} />
          <div className="speedo" aria-label="Your speed"><b>{Math.round((phase === "demo" ? Math.min(now.speed ?? 0, { car: 13, motor: 13, bike: 5, foot: 1.35 }[mode]) : now.speed ?? 0) * 3.6)}</b><span>km/h</span></div>
          {now.caption && !talk.open && <div className={talking ? "caption talking" : "caption"}><span className="waves" aria-hidden><i /><i /><i /><i /></span><p key={now.caption} aria-live="polite">{now.caption.split(" ").map((w, i) => <span key={i} style={{ animationDelay: `${i * 45}ms` }}>{w} </span>)}{now.asked && <small>You asked: {now.asked}</small>}</p></div>}
          {talk.open && <Asking talk={talk} lang={lang} look={turn?.landmark ? turn.landmark.name.split(/\s*[(|]|\s+[-–]\s/)[0] : ""} onAsk={question} onListen={openEars} onClose={quiet} />}
          {telling && <div className="telling"><p>What do you see?</p><div>{roadKinds.map(([k, t]) => <button key={k} type="button" onClick={() => tell(k)}><svg viewBox="0 0 24 24" className={`roadsign ${k}`} aria-hidden><path d={roadIcons[k]} /></svg>{t}</button>)}</div></div>}
          <footer className="gobar">
            <p><b>{clock(Date.now() + stay * 1000)}</b><span>{lasting(stay)}<em>, {far(trip.meters * share)}</em></span></p>
            <button type="button" className="askbtn" aria-label="Ask Dapi" aria-expanded={talk.open} onClick={() => { setTelling(false); if (talk.open) quiet(); else openEars(); }}><Mic size={21} aria-hidden /> <em>Ask<span> Dapi</span></em></button>
            {!follow ? <button type="button" className="icon round" aria-label="Follow me" onClick={() => { live.current.follow = true; setFollow(true); }}><LocateFixed size={21} aria-hidden />Follow</button> : phase === "demo" && <button type="button" className="icon round" aria-label="Skip to the next turn" title="Skip to the next turn" onClick={skip}><FastForward size={21} aria-hidden />Skip</button>}
            <button type="button" className="icon round" aria-label="Report something on the road" title="Report something on the road" aria-expanded={telling} onClick={() => setTelling(!telling)}><TriangleAlert size={21} aria-hidden />Report</button>
            <button type="button" className="icon round" aria-pressed={muted} aria-label={muted ? "Turn voice on" : "Mute voice"} onClick={() => { voice.current?.mute(!muted); setMuted(!muted); }}>{muted ? <VolumeX size={22} aria-hidden /> : <Volume2 size={22} aria-hidden />}{muted ? "Muted" : "Voice"}</button>
            <button type="button" className="icon round end" aria-label="End the trip" onClick={finish}><X size={22} aria-hidden />End</button>
          </footer>
        </>
      )}
      {phase === "done" && to && (
        <section className="arrived" role="status">
          <span className="tickmark" aria-hidden><Check size={44} strokeWidth={2.6} /></span><h1>Naabot na ta!</h1><p>You are at <b>{to.name}</b>.</p><button type="button" className="btn" onClick={finish}>Done</button>
        </section>
      )}
    </div>
  );
}

// You talk or type, Dapi answers.
function Asking({ talk, lang, look, onAsk, onListen, onClose }: { talk: { ears: boolean; words: string; note: string }; lang: Lang; look: string; onAsk: (t: string) => void; onListen: () => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const tries = lang === "en" ? [look ? `Do I turn at ${look}?` : "Do I turn here?", "What's next?", "How far is it?"] : [look ? `Moliko ko sa ${look}?` : "Moliko ko dinhi?", "Unsa ang sunod?", "Layo pa ba?"];
  return (
    <section className="talkbox" aria-label="Ask Dapi">
      <button type="button" className="icon" aria-label="Close" onClick={onClose}><X size={20} /></button>
      {talk.ears ? <p className="hearing" role="status"><span className="waves" aria-hidden><i /><i /><i /><i /></span>{talk.words || "Listening. Go ahead, ask me."}</p>
        : <><p role="status">{talk.note}</p>
          <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAsk(text.trim()); }}><input autoFocus aria-label="Your question" placeholder="Do I turn right at the Jollibee?" value={text} onChange={(e) => setText(e.target.value)} maxLength={160} />
            {canListen() && <button type="button" className="icon round" aria-label="Speak" onClick={onListen}><Mic size={20} /></button>}<button type="submit" className="icon round" aria-label="Send"><Send size={19} /></button></form></>}
      <ul>{tries.map((t) => <li key={t}><button type="button" onClick={() => onAsk(t)}>{t}</button></li>)}</ul>
    </section>
  );
}

// One end of the trip: a list of quick choices, or type any place.
