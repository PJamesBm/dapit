"use client";
import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { Star, X } from "lucide-react";
import { MapView, type MapHandle } from "./MapView";
import { photoUrl } from "./ui";
import type { Point } from "@/lib/geo";
import type { Result } from "@/lib/types";
import { everywhere as areas } from "@/lib/site";

const Errors = createContext<Record<string, string>>({});
const Busy = createContext(false);

// Every form on the site uses this: it sends the form to a server action and shows what came back.
export function ActionForm({ action, children, className, onDone, confirm }: { action: (f: FormData) => Promise<Result>; children: ReactNode; className?: string; onDone?: (r: Result) => void; confirm?: string }) {
  const [result, setResult] = useState<Result>({});
  const [busy, start] = useTransition();
  const [sure, setSure] = useState<FormData | null>(null), [long, setLong] = useState(false);
  // Say so when it takes a while, so nobody refreshes the page halfway.
  useEffect(() => { if (!busy) return setLong(false); const t = setTimeout(() => setLong(true), 2000); return () => clearTimeout(t); }, [busy]);
  const run = (data: FormData) => start(async () => {
    try {
      const r = (await action(data)) ?? {};
      setResult(r);
      if (!r.error) onDone?.(r);
    } catch (e) {
      // A redirect also arrives as an "error": let Next.js handle that one.
      if (String((e as any)?.digest ?? "").startsWith("NEXT_")) throw e;
      setResult({ error: "Could not reach the server. Check your connection and try again." });
    }
  });
  return (
    <form method="post" className={className} noValidate onSubmit={(e) => {
      e.preventDefault();
      const button = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const data = new FormData(e.currentTarget, button);
      if (confirm) setSure(data); else run(data);
    }}>
      <Errors value={result.fields ?? {}}><Busy value={busy}>{children}</Busy></Errors>
      {sure && confirm && (
        <div className="sure" role="alertdialog" aria-label={confirm}>
          <p>{confirm}</p>
          <button type="button" className="danger" onClick={() => { run(sure); setSure(null); }}>Yes, continue</button>
          <button type="button" className="plain" onClick={() => setSure(null)}>Cancel</button>
        </div>
      )}
      <p className={result.error ? "said bad" : "said"} role="status">{busy ? (long ? "Still working. Please keep this page open." : "") : result.error ?? result.ok ?? ""}</p>
    </form>
  );
}
export function Submit({ children, className, name, value }: { children: ReactNode; className?: string; name?: string; value?: string }) {
  const busy = useContext(Busy);
  return <button type="submit" className={className} name={name} value={value} disabled={busy} aria-busy={busy || undefined}>{children}</button>;
}

export function Field({ name, label, hint, children }: { name: string; label: string; hint?: string; children: (p: { id: string; name: string; "aria-invalid": boolean; "aria-describedby": string }) => ReactNode }) {
  const id = useId(), error = useContext(Errors)[name];
  return (
    <div className={error ? "field wrong" : "field"}>
      <label htmlFor={id}>{label}</label>
      {children({ id, name, "aria-invalid": !!error, "aria-describedby": id + "h" })}
      <small id={id + "h"}>{error ?? hint ?? ""}</small>
    </div>
  );
}
type InputProps = { name: string; label: string; hint?: string; type?: string; value?: string | number | null; max?: number; placeholder?: string; auto?: string; mode?: "numeric" | "email" | "url" };
export const Input = ({ name, label, hint, type = "text", value, max, placeholder, auto, mode }: InputProps) => (
  <Field name={name} label={label} hint={hint}>{(p) => <input {...p} type={type} defaultValue={value ?? ""} maxLength={max} placeholder={placeholder} autoComplete={auto} inputMode={mode} />}</Field>
);
export const Area = ({ name, label, hint, value, max, rows = 4 }: { name: string; label: string; hint?: string; value?: string; max?: number; rows?: number }) => (
  <Field name={name} label={label} hint={hint}>{(p) => <textarea {...p} defaultValue={value} maxLength={max} rows={rows} />}</Field>
);
export const Select = ({ name, label, hint, value, options }: { name: string; label: string; hint?: string; value?: string; options: (string | [string, string])[] }) => (
  <Field name={name} label={label} hint={hint}>{(p) => <select {...p} defaultValue={value}>{options.map((o) => { const [v, t] = typeof o === "string" ? [o, o] : o; return <option key={v} value={v}>{t}</option>; })}</select>}</Field>
);
export function Checks({ name, label, options, value = [] }: { name: string; label: string; options: string[]; value?: string[] }) {
  const error = useContext(Errors)[name];
  return (
    <fieldset className={error ? "checks wrong" : "checks"}>
      <legend>{label}</legend>
      {options.map((o) => <label key={o} className="chip"><input type="checkbox" name={name} value={o} defaultChecked={value.includes(o)} />{o}</label>)}
      {error && <small>{error}</small>}
    </fieldset>
  );
}
export const Tick = ({ name, label, value }: { name: string; label: ReactNode; value?: boolean }) => {
  const error = useContext(Errors)[name];
  return <label className={error ? "tick wrong" : "tick"}><input type="checkbox" name={name} defaultChecked={value} /><span>{label}{error && <small>{error}</small>}</span></label>;
};
export function StarInput({ value = 0 }: { value?: number }) {
  const [n, setN] = useState(value), error = useContext(Errors).rating;
  return (
    <fieldset className={error ? "starpick wrong" : "starpick"}>
      <legend>Your rating</legend>
      {[1, 2, 3, 4, 5].map((i) => (
        <label key={i} title={`${i} star${i > 1 ? "s" : ""}`}>
          <input type="radio" name="rating" value={i} checked={n === i} onChange={() => setN(i)} />
          <Star size={28} fill={i <= n ? "currentColor" : "none"} aria-hidden /><span className="sr">{i} star{i > 1 ? "s" : ""}</span>
        </label>
      ))}
      {error && <small>{error}</small>}
    </fieldset>
  );
}

// Phone photos are huge. This shrinks them in the browser first, which also removes the hidden GPS location.
async function shrink(file: File, side = 1400): Promise<Blob> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, side / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("empty"))), "image/jpeg", 0.82));
}
export function PhotoInput({ name, label, value = [], max = 8, hint }: { name: string; label: string; value?: string[]; max?: number; hint?: string }) {
  const [ids, setIds] = useState(value), [busy, setBusy] = useState(0), [error, setError] = useState("");
  const id = useId();
  async function add(files: FileList | null) {
    setError("");
    const room = max === 1 ? 1 : max - ids.length;
    const picked = [...(files ?? [])].slice(0, room);
    if (files && files.length > room) setError(`Only ${max} photos fit here.`);
    for (const f of picked) {
      setBusy((n) => n + 1);
      try {
        const res = await fetch("/api/photos", { method: "POST", body: await shrink(f), headers: { "Content-Type": "image/jpeg" } });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error);
        setIds((old) => (max === 1 ? [out.id] : [...old, out.id]));
      } catch (e) { setError((e as Error).message?.length > 8 && !/decode|source image/i.test((e as Error).message) ? (e as Error).message : `"${f.name}" is not a photo this browser can open.`); }
      setBusy((n) => n - 1);
    }
  }
  return (
    <div className="photos">
      <span className="lab" id={id}>{label}</span>
      <div className="row">
        {ids.map((p, i) => (
          <span className="thumb" key={p}>
            <img src={photoUrl(p)} alt={`Photo ${i + 1}`} /><input type="hidden" name={name} value={p} />
            <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setIds(ids.filter((x) => x !== p))}><X size={16} /></button>
          </span>
        ))}
        {!ids.length && <input type="hidden" name={name} value="" />}
        {(ids.length < max || max === 1) && <label className="add"><input type="file" accept="image/*" multiple={max > 1} aria-labelledby={id} onChange={(e) => { add(e.target.files); e.target.value = ""; }} />{busy ? "Adding" : max === 1 && ids.length ? "Change" : "Add photo"}</label>}
      </div>
      <small className={error ? "bad" : ""}>{error || hint}</small>
    </div>
  );
}

// Tap the map to choose a spot. Used for listings and for your own places.
export function SpotInput({ value, label }: { value?: Point | null; label: string }) {
  const [spot, setSpot] = useState<Point | null>(value ?? null);
  const map = useRef<MapHandle>(null), error = useContext(Errors).lat;
  return (
    <div className={error ? "spot wrong" : "spot"}>
      <div className="spothead">
        <span className="lab">{label}</span>
        <select aria-label="Move the map to an area" defaultValue="" onChange={(e) => { const a = areas.find((x) => x.name === e.target.value); if (a) map.current?.goTo(a, 15); }}>
          <option value="" disabled>Jump to an area</option>
          {areas.map((a) => <option key={a.name}>{a.name}</option>)}
        </select>
      </div>
      <div className="spotmap"><MapView ref={map} label={label} start={spot ? { ...spot, zoom: 15.5 } : undefined} pin={spot} onPin={setSpot} onTap={setSpot} /></div>
      <input type="hidden" name="lat" value={spot?.lat ?? ""} /><input type="hidden" name="lng" value={spot?.lng ?? ""} />
      <small>{error ?? (spot ? "Drag the pin to adjust it." : "Tap the map to place the pin.")}</small>
    </div>
  );
}
