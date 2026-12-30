"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, CornerUpRight, Link2, ThumbsUp, UserPlus, X } from "lucide-react";
import { End, findStreet, whereAmI, type Spot } from "./End";
import { clock } from "./Karon";
import { MapView, type MapHandle, type Mark } from "./MapView";
import { GroupIcon, whereIs } from "./SpotCard";
import { Loading } from "./ui";
import type { Mood } from "@/lib/mapStyle";
import { goings, hoursOf, wants, type Going, type Meet, type MeetPlace, type Want } from "@/lib/meetTypes";
import { moodNow } from "@/lib/sky";
import type { Place } from "@/lib/types";

/* TAGBO: "to meet", in Bisaya. Add where everyone starts, and Dapit finds the places that are fair for all of you.
   Alone, everything stays in this page. When you share it, friends open the link and add themselves (lib/meet.ts). */

type Person = { key: string; name: string; spot: Spot | null; going: Going; mine: boolean };
const blank = (name = ""): Person => ({ key: Math.random().toString(36).slice(2), name, spot: null, going: "jeep", mine: true });
const keys = (code: string) => { try { return localStorage.getItem(`tagbo-${code}`) ?? ""; } catch { return ""; } };

export function Tagbo({ code, me, places: saved }: { code?: string; me?: string; places: Place[] }) {
  const [people, setPeople] = useState<Person[]>(code ? [] : [blank(me ?? "Me"), blank("")]), [want, setWant] = useState<Want>("food"), [hour, setHour] = useState<number | null>(null);
  const [found, setFound] = useState<MeetPlace[] | null>(null), [at, setAt] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState(""), [tapping, setTapping] = useState<string | null>(null);
  const [meet, setMeet] = useState<Meet | null>(null), [adding, setAdding] = useState<Person>(() => blank(me ?? "")), [copied, setCopied] = useState(false), [mood, setMood] = useState<Mood>("day"), [wide, setWide] = useState(true), [drawnMap, setDrawnMap] = useState(false);
  const map = useRef<MapHandle>(null), secret = useRef(""), drawn = useRef("");
  useEffect(() => { setMood(moodNow()); const q = matchMedia("(min-width: 821px)"), see = () => setWide(q.matches); see(); q.addEventListener("change", see); return () => q.removeEventListener("change", see); }, []);

  /* Shared: look every few seconds if somebody joined or voted. */
  const take = useCallback((m: Meet) => { setMeet(m); setWant(m.want); setHour(m.hour); setPeople(m.people.map((p) => ({ key: p.id, name: p.name, going: p.going, mine: p.mine, spot: { lat: p.lat, lng: p.lng, name: p.place } }))); setFound(m.people.length > 1 ? m.places : null); }, []);
  useEffect(() => {
    if (!code) return;
    secret.current = keys(code); let on = true;
    const look = () => { if (document.hidden) return; fetch(`/api/meet/${code}`, { headers: { "x-tagbo": secret.current } }).then((r) => r.json()).then((m) => { if (!on) return; if (m.error) { setError(m.error); clearInterval(t); } else take(m); }).catch(() => {}); };
    const t = setInterval(look, 4000); look();
    return () => { on = false; clearInterval(t); };
  }, [code, take]);
  async function change(body: object) {
    setError(""); setBusy(true);
    const r = await fetch(`/api/meet/${code}`, { method: "POST", headers: { "Content-Type": "application/json", "x-tagbo": secret.current }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ error: "No connection. Try again." }));
    setBusy(false); if (r.error) return setError(r.error);
    secret.current = r.secret; try { localStorage.setItem(`tagbo-${code}`, r.secret); } catch {}
    take(r.meet); return true;
  }

  /* Alone: search again when something changes. */
  const ready = people.filter((p) => p.spot), ask = code ? "" : JSON.stringify([ready.map((p) => [p.spot!.lat, p.spot!.lng, p.going]), want, hour]);
  useEffect(() => {
    if (code) return; if (ready.length < 2) { setFound(null); return; }
    let old = false; setBusy(true); setError("");
    const t = setTimeout(() => fetch("/api/meet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ people: ready.map((p) => ({ ...p.spot, going: p.going })), want, hour }) }).then((r) => r.json()).then((d) => { if (old) return; setBusy(false); setAt(0); if (d.error) { setError(d.error); setFound(null); } else setFound(d.places); }).catch(() => { if (!old) { setBusy(false); setError("No connection. Try again."); } }), 250);
    return () => { old = true; clearTimeout(t); };
  }, [ask]); // eslint-disable-line react-hooks/exhaustive-deps

  /* The map: everyone on it, with a road to the place you look at. */
  const spot = found?.[Math.min(at, (found?.length ?? 1) - 1)] ?? null, name = (p: Person, i: number) => p.name.trim() || `Friend ${i + 1}`;
  const here = people.map((p, i) => ({ ...p, name: name(p, i) })).filter((p) => p.spot);
  const marks = useMemo<Mark[]>(() => here.map((p) => ({ id: p.key, lat: p.spot!.lat, lng: p.spot!.lng, text: p.name, tone: "start" as const })), [JSON.stringify(here.map((p) => [p.key, p.name, p.spot]))]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lines that bend a little, so they do not hide each other and you see who comes from where.
  const lines = useMemo(() => (spot ? here.map((p) => { const a = p.spot!, dx = spot.lng - a.lng, dy = spot.lat - a.lat, c = [a.lng + dx / 2 - dy * 0.16, a.lat + dy / 2 + dx * 0.16]; return Array.from({ length: 25 }, (_, i) => { const t = i / 24, u = 1 - t; return [u * u * a.lng + 2 * u * t * c[0] + t * t * spot.lng, u * u * a.lat + 2 * u * t * c[1] + t * t * spot.lat] as [number, number]; }); }) : []), [spot?.id, marks]); // eslint-disable-line react-hooks/exhaustive-deps
  const pad = useMemo(() => (wide ? { left: 544 } : { top: 130, bottom: Math.round(innerHeight * 0.56) }), [wide]);
  useEffect(() => { if (!drawnMap) return; const pts = [...marks, ...(spot ? [spot] : [])].map((p) => [p.lng, p.lat] as [number, number]), key = JSON.stringify(pts); if (key === drawn.current || !pts.length) return; drawn.current = key; if (pts.length === 1) map.current?.goTo({ lng: pts[0][0], lat: pts[0][1] }, 14); else map.current?.fit(pts); }, [marks, spot, pad, drawnMap]);

  const edit = (key: string, x: Partial<Person>) => (key === adding.key ? setAdding((p) => ({ ...p, ...x })) : setPeople((l) => l.map((p) => (p.key === key ? { ...p, ...x } : p))));
  async function choose(key: string, v: string) {
    setError(""); if (v === "tap") return setTapping(key);
    if (v === "me") { try { edit(key, { spot: await whereAmI() }); } catch (e) { setError((e as Error).message); } return; }
    const p = saved.find((x) => x.id === v), { everywhere } = await import("@/lib/site"), a = everywhere.find((x) => x.name === v);
    if (p) edit(key, { spot: { lat: p.lat, lng: p.lng, name: p.label } }); else if (a) edit(key, { spot: { lat: a.lat, lng: a.lng, name: a.name } });
  }
  const find = async (key: string, t: string) => { setError(""); try { edit(key, { spot: await findStreet(t) }); } catch (e) { setError((e as Error).message); } };
  async function share() {
    let link = code ? location.href : "";
    if (!code) {
      setBusy(true);
      const r = await fetch("/api/meet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ share: true, want, hour, people: people.map((p, i) => ({ ...p, name: name(p, i) })).filter((p) => p.spot).map((p) => ({ ...p.spot, name: p.name, place: p.spot!.name, going: p.going })) }) }).then((x) => x.json()).catch(() => ({ error: "No connection. Try again." }));
      setBusy(false); if (r.error) return setError(r.error);
      try { localStorage.setItem(`tagbo-${r.code}`, r.secret); } catch {}
      link = `${location.origin}/tagbo/${r.code}`; try { await navigator.clipboard.writeText(link); } catch {}
      location.href = link; return;
    }
    const text = spot && meet?.voted ? `Tagbo ta sa ${spot.name}!` : "Asa ta magtagbo? Add where you start:";
    if (navigator.share && !wide) { try { await navigator.share({ title: "Tagbo", text, url: link }); return; } catch {} }
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setError(`Copy this link: ${link}`); }
  }
  const mine = people.some((p) => p.mine), most = spot ? Math.max(...spot.minutes) : 0, start = found?.length ? ready.length : 0;
  const going = (p: Person, disabled = false) => <select aria-label={`How does ${p.name || "this person"} go?`} value={p.going} disabled={disabled} onChange={(e) => edit(p.key, { going: e.target.value as Going })}>{goings.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>;
  const row = (p: Person, i: number) => (
    <div className="friend" key={p.key}>
      <input className="called" aria-label="Name" placeholder={`Friend ${i + 1}`} maxLength={24} value={p.name} onChange={(e) => edit(p.key, { name: e.target.value })} />
      {going(p)}
      <End which={p.key} label={`Where does ${p.name || "this person"} start?`} hint="Starts from" spot={p.spot} places={saved} onChoose={choose} onFind={find} onSpot={(s) => edit(p.key, { spot: s })} />
      {!code && people.length > 2 && <button type="button" className="icon off" aria-label={`Remove ${p.name || "this person"}`} onClick={() => setPeople(people.filter((x) => x.key !== p.key))}><X size={18} /></button>}
    </div>
  );
  return (
    <div className="tagbo">
      <MapView ref={map} onReady={() => setDrawnMap(true)} label="Map with your friends and the meeting place" mood={mood} marks={marks} lines={lines} hits={found ?? undefined} pad={pad} chosen={spot ? { id: spot.id, name: spot.name, lat: spot.lat, lng: spot.lng } : undefined} onSpot={(s) => { const i = found?.findIndex((x) => x.id === s.id) ?? -1; if (i >= 0) setAt(i); }}
        onTap={tapping ? (p) => { edit(tapping, { spot: { ...p, name: "Chosen spot" } }); setTapping(null); } : undefined} />
      {tapping ? <p className="taphint">Tap the map where this person starts. <button type="button" className="link" onClick={() => setTapping(null)}>Cancel</button></p> : (
        <section className="tagcard" aria-label="Meet in the middle">
          <header><h1>Tagbo ta!</h1><p>Meet at a place that is fair for everyone.</p></header>
          {code && !meet && !error && <Loading rows={4} text="Opening your Tagbo" />}
          {!code && <div className="friends">{people.map(row)}{people.length < 8 && <button type="button" className="more" onClick={() => setPeople([...people, blank()])}><UserPlus size={19} aria-hidden /> Add a friend</button>}</div>}
          {meet && <ul className="crew">{people.map((p, i) => <li key={p.key}><span className={`face f${i % 5}`}>{p.name[0]}</span><span><b>{p.name}</b><small>{p.spot?.name}, by {goings.find((g) => g.id === p.going)?.label.toLowerCase()}</small></span>{p.mine && <button type="button" className="icon" aria-label={`Remove ${p.name}`} onClick={() => change({ leave: p.key })}><X size={18} /></button>}</li>)}</ul>}
          {meet && !mine && <div className="joinin"><h2>Join in</h2>{row(adding, people.length)}<button type="button" className="btn wide" disabled={!adding.spot || !adding.name.trim() || busy} onClick={() => change({ join: { ...adding.spot, place: adding.spot!.name, name: adding.name, going: adding.going } })}>Add me</button><p className="quiet small">Your friends see your area, not your exact spot.</p></div>}
          {(!code || mine) && <>
            <div className="chips" role="group" aria-label="What do you want to do?">{(Object.keys(wants) as Want[]).map((w) => <button key={w} type="button" aria-pressed={want === w} onClick={() => (code ? change({ want: w, hour }) : setWant(w))}>{wants[w].label}</button>)}</div>
            <div className="chips thin" role="group" aria-label="When?">{hoursOf.map((h) => <button key={h.label} type="button" aria-pressed={hour === h.hour} onClick={() => (code ? change({ want, hour: h.hour }) : setHour(h.hour))}>{h.label}</button>)}</div></>}
          {error && <p className="bad" role="alert">{error}</p>}
          {busy && !found && <Loading rows={3} text="Looking for the fair middle" />}
          {!code && ready.length < 2 && <p className="quiet">Add where two people start, and the places show up here.</p>}
          {meet && people.length < 2 && <p className="quiet">Send the link to your friends. When they add where they start, the places show up here.</p>}
          {found && !found.length && !busy && <p className="quiet">Nothing like that is in the middle of you. Try something else, like Kaon.</p>}
          {!!found?.length && (
            <ol className={busy ? "middles wait" : "middles"}>{found.map((s, i) => (
              <li key={s.id} className={i === at ? "on" : ""}>
                <button type="button" className="pickit" aria-pressed={i === at} onClick={() => setAt(i)}><span className="disc eats"><GroupIcon group={s.group} size={18} /></span><span><b>{s.name}</b><small>{[s.type, whereIs(s)].filter(Boolean).join(", ")}</small></span><em>{Math.max(...s.minutes)} min<small>longest trip</small></em></button>
                {i === at && <div className="fair">
                  {s.minutes.slice(0, start || undefined).map((m, k) => <p key={k}><span>{(code ? people : ready)[k] ? name((code ? people : ready)[k], people.indexOf((code ? people : ready)[k])) : ""}</span><i><b style={{ width: `${Math.max(5, (m / most) * 100)}%` }} /></i><span>{m} min{hour != null && <small>leave {clock(at8(hour) - m * 60_000)}</small>}</span></p>)}
                  <div className="acts"><Link className="btn" href={`/go?to=${s.lat.toFixed(5)},${s.lng.toFixed(5)}&name=${encodeURIComponent(s.name)}`}><CornerUpRight size={18} aria-hidden /> Directions</Link>
                    {code && mine && <button type="button" className="btn ghost" aria-pressed={meet?.voted === s.id} onClick={() => change({ vote: meet?.voted === s.id ? null : s.id })}>{meet?.voted === s.id ? <Check size={18} aria-hidden /> : <ThumbsUp size={18} aria-hidden />} {meet?.voted === s.id ? "Your vote" : "Vote"}</button>}</div></div>}
                {!!s.votes?.length && <p className="voted">{s.votes.join(", ")} {s.votes.length === 1 ? "wants" : "want"} this one</p>}
              </li>))}</ol>
          )}
          {(code ? mine : ready.length > 0) && <button type="button" className={found?.length || code ? "btn wide sharelink" : "btn ghost wide sharelink"} disabled={busy} onClick={share}>{copied ? <Check size={19} aria-hidden /> : <Link2 size={19} aria-hidden />} {copied ? "Link copied" : code ? "Share the link" : "Let friends add themselves"}</button>}
          <p className="quiet small">Times are estimates with the usual traffic of that hour. Places come from the open Overture list, so call ahead.{code ? " This link stops working after three days, and everything in it is deleted." : ""}</p>
        </section>
      )}
    </div>
  );
}
// The next time it is this hour, on your own clock.
function at8(hour: number) { const d = new Date(); d.setHours(Math.floor(hour), (hour % 1) * 60, 0, 0); if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1); return d.getTime(); }
