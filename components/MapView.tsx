"use client";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { GeoJSONSource, Map as MapLibre, Marker } from "maplibre-gl";
import { driveStyle, mapStyle, type Light, type Mood } from "@/lib/mapStyle";
import type { Ride, Scene } from "@/lib/scene";
import type { Level } from "@/lib/traffic";
import { pinText } from "@/lib/format";
import { circle, type Point } from "@/lib/geo";
import { lengthOf, pointAt } from "@/lib/nav";
import { groupList, groups, type Group } from "@/lib/placeTypes";
import type { AreaFilter } from "@/lib/filters";
import { kindList, kinds } from "@/lib/kinds";
import { pictureUrl } from "./ui";
import { noteKinds } from "@/lib/options";
import type { Listing, Note, Place, Spot } from "@/lib/types";
import { site } from "@/lib/site";

export type MapHandle = {
  goTo: (p: Point, zoom?: number) => void;
  zoom: (by: number) => void;
  fly: (p: Point, zoom: number, seconds?: number) => void; // a big swoop, like a drone
  ripple: (p: Point, km: number, times?: number) => void; // rings that run outward over the ground
  fit: (points: [number, number][]) => void;
  box: () => [number, number, number, number] | null;
  center: () => Point | null;
  route: (line: [number, number][] | null, levels?: Stretch[], turns?: { at: number; turn: string }[]) => void; // draws the way, growing from start to end, colored by traffic
  passed: (meters: number) => void; // greys out the part already travelled
  ride: (at: (Point & { bearing: number; along: number; speed: number }) | null) => void; // where you are, while driving
  camera: (c: { lng: number; lat: number; zoom: number; pitch: number; bearing: number }) => void;
};
export type Stretch = { from: number; to: number; level: Level };
export type Mark = { id: string; lat: number; lng: number; text: string; tone: "start" | "end" | "look" };
const calm = () => document.documentElement.dataset.calm === "1";
type Props = {
  ref?: Ref<MapHandle>;
  listings?: Listing[];
  activeId?: string | null;
  onPick?: (id: string) => void;
  places?: Place[];
  area?: AreaFilter;
  drawing?: [number, number][] | null; // the corners tapped so far, or null when not drawing
  onTap?: (p: Point) => void; // set this to be told where people tap
  onMoved?: () => void;
  start?: Point & { zoom?: number; pitch?: number; bearing?: number };
  pin?: Point | null; // one draggable pin, used in forms
  onPin?: (p: Point) => void;
  label: string;
  bare?: boolean; // no zoom buttons: the page has its own
  mood?: Mood; // light or dark
  drive?: { light: Light; ride: Ride } | null; // the realistic driving view (lib/scene.ts)
  signs?: { id: string; kind: string; lat: number; lng: number }[]; // road reports
  flow?: boolean; // live traffic, when there is a key for it
  tall?: boolean; // tilt the map and raise the buildings
  notes?: Note[];
  onNote?: (id: string) => void;
  lines?: [number, number][][]; // from every friend to the meeting place (Tagbo)
  marks?: Mark[]; // name boards: start, end, and the landmark to look for
  pad?: { top?: number; left?: number; bottom?: number; right?: number }; // parts of the map covered by panels
  onDrag?: () => void;
  onReady?: () => void; // the map can be moved now
  atlas?: boolean; // show every place in Cebu, from /api/atlas/box
  hits?: Spot[]; // places that were searched for: drawn bigger
  chosen?: (Point & { id?: string; name: string }) | null; // the one place that is open now
  onSpot?: (s: { id?: string; name: string; type?: string } & Point) => void;
  onPress?: (p: Point) => void; // right click, or hold your finger still
};

// The library is large, so it is downloaded only when a map is really shown.
let library: Promise<typeof import("maplibre-gl")> | null = null;
const loadLibrary = () => (library ??= import("maplibre-gl").then((m) => { m.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs"); return m; }));

// The round icons on the map are drawn here, from the line drawings in lib/placeTypes.ts.
function sign(path: string, size: number, back: string, ink: string) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d")!, r = size / 2, glyph = size * 0.56;
  g.beginPath(); g.arc(r, r, r - 1, 0, 7); g.fillStyle = "#ffffff"; g.fill();
  g.beginPath(); g.arc(r, r, r - size / 11, 0, 7); g.fillStyle = back; g.fill();
  g.translate(r - glyph / 2, r - glyph / 2); g.scale(glyph / 24, glyph / 24);
  g.strokeStyle = ink; g.lineWidth = 2.3; g.lineCap = g.lineJoin = "round"; g.stroke(new Path2D(path));
  return g.getImageData(0, 0, size, size);
}
const disc = (group: Group, big: boolean) => { const eats = groups[group].kind === "eat"; return sign(groups[group].icon, big ? 60 : 44, eats ? "#ffd21f" : big ? "#141414" : "#5d5d5a", eats ? "#141414" : "#ffffff"); };
// What people report on the road: line drawings, on orange or red.
export const roadIcons: Record<string, string> = { traffic: "M5 11l1.6-4.4A2 2 0 0 1 8.5 5.3h7a2 2 0 0 1 1.9 1.3L19 11v6h-2.4M5 11v6h2.4M5 11h14M9.6 17h4.8M7.5 14h.01M16.5 14h.01", flood: "M3 10c3-3 6 3 9 0s6-3 9 0M3 16c3-3 6 3 9 0s6-3 9 0", crash: "M12 4l9 16H3zM12 10v4.5M12 17.4h.01", closed: "M6 12h12M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", works: "M9 20h6M10 20l2-15 2 15M5 20h14M10.8 12h2.4" };
// Walls with windows for the houses in the driving view. At night, some windows have light.
function walls(m: MapLibre, light: Light) {
  const base = { day: ["#e9e2d5", "#d9dcdc", "#efe9df", "#cfd6d3"], dusk: ["#b79a88", "#a3999a", "#bda08c", "#94939c"], night: ["#2b2e37", "#272a32", "#31323a", "#242831"] }[light], glass = { day: "#8ba6b3", dusk: "#5f6078", night: "#14161c" }[light];
  base.forEach((color, k) => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!; g.fillStyle = color; g.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) { const lit = light !== "day" && (x * 2 + y + k * 3) % (light === "night" ? 3 : 4) === 0; g.fillStyle = lit ? ["#ffd98a", "#ffe9bd", "#f7c66a", "#ffdf9c"][k] : glass; g.fillRect(8 + x * 32, 9 + y * 32, k === 1 ? 20 : 15, 15); }
    m.addImage(`wall-${k}`, g.getImageData(0, 0, 64, 64), { pixelRatio: 2 });
  });
  m.setPaintProperty("tall", "fill-extrusion-pattern", ["match", ["%", ["to-number", ["id"], 3], 4], 0, "wall-0", 1, "wall-1", 2, "wall-2", "wall-3"]);
}
const empty = { type: "FeatureCollection" as const, features: [] };
const feature = (geometry: any) => ({ type: "FeatureCollection" as const, features: [{ type: "Feature" as const, properties: {}, geometry }] });

export function MapView({ ref, listings, activeId, onPick, places, bare, area, drawing, onTap, onMoved, start, pin, onPin, label, mood = "day", tall = false, notes, onNote, lines, marks, pad, onDrag, onReady, atlas, hits, chosen, onSpot, onPress, drive = null, signs, flow }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const lib = useRef<typeof import("maplibre-gl") | null>(null);
  const pins = useRef(new Map<string, { marker: Marker; el: HTMLButtonElement; at: Point }>());
  const [ready, setReady] = useState(0); // goes up each time the map gets a new style, so everything on it is drawn again
  const [problem, setProblem] = useState<"" | "streets" | "map">("");
  // The map lives outside React, so its events read the newest props from here.
  const now = useRef({ drive, atlas, onSpot, onPress, onPick, onTap, onMoved, onPin, activeId, listings, places, onNote, mood, notes, pad, onDrag, onReady, tall, bare });
  now.current = { drive, atlas, onSpot, onPress, onPick, onTap, onMoved, onPin, activeId, listings, places, onNote, mood, notes, pad, onDrag, onReady, tall, bare };

  const look = drive ? `drive-${drive.light}` : mood, drawn = useRef<string>(look); // the look the map has right now
  const scene = useRef<Scene | null>(null), styleOf = () => (now.current.drive ? driveStyle(now.current.drive.light) : mapStyle(now.current.mood));
  const styled = useRef(false); // false while a new look is loading: MapLibre refuses changes to its layers in that moment
  // While a new style loads, the old layers are gone for a moment. Drawing waits, and runs again when "ready" goes up.
  const way = useRef<{ line: [number, number][]; shown: number; passed: number; total: number; levels: Stretch[]; turns: { at: number; turn: string }[] } | null>(null);
  const space = () => ({ top: 0, left: 0, bottom: 0, right: 0, ...now.current.pad });
  const draw = (id: string, data: any) => (map.current?.getSource(id) as GeoJSONSource | undefined)?.setData(data);

  /* 1. Create the map once. */
  useEffect(() => {
    let gone = false;
    const s: NonNullable<Props["start"]> = start ?? { ...site.center, zoom: site.zoom };
    loadLibrary().then((ml) => {
      if (gone || !box.current) return;
      lib.current = ml;
      let m: MapLibre;
      try {
        m = new ml.Map({ container: box.current, style: styleOf(), center: [s.lng, s.lat], zoom: s.zoom ?? 14, attributionControl: { compact: true }, pitch: s.pitch ?? 0, bearing: s.bearing ?? 0, maxPitch: 78, maxZoom: 22, pixelRatio: Math.min(devicePixelRatio, 2) });
      } catch { setProblem("map"); return; } // the device cannot draw 3D graphics
      m.dragRotate.disable();
      m.touchZoomRotate.disableRotation();
      m.touchPitch.disable();
      if (!now.current.bare) m.addControl(new ml.NavigationControl({ showCompass: false }), "bottom-right");
      m.on("style.load", () => {
        for (const id of ["area", "draw", "lines", "route", "passed", "rings", "places", "hits", "named", "holes", "chosen", "signs"]) m.addSource(id, { type: "geojson", data: empty, ...(id === "places" && now.current.atlas !== undefined ? { attribution: '<a href="https://overturemaps.org" target="_blank">Overture Maps</a>' } : {}) });
        m.addLayer({ id: "area-fill", type: "fill", source: "area", paint: { "fill-color": "#141414", "fill-opacity": 0.035 } });
        m.addLayer({ id: "area-line", type: "line", source: "area", paint: { "line-color": "#141414", "line-width": 2.5, "line-dasharray": [2, 1.5] } });
        m.addLayer({ id: "rings", type: "line", source: "rings", paint: { "line-color": "#141414", "line-width": ["get", "w"], "line-opacity": ["get", "o"] } });
        m.addLayer({ id: "draw-line", type: "line", source: "draw", paint: { "line-color": "#141414", "line-width": 3 } });
        m.addLayer({ id: "draw-dot", type: "circle", source: "draw", paint: { "circle-radius": 6, "circle-color": "#ffd21f", "circle-stroke-color": "#141414", "circle-stroke-width": 2.5 } });
        m.addLayer({ id: "lines-under", type: "line", source: "lines", layout: { "line-cap": "round" }, paint: { "line-color": "#141414", "line-width": 8 } });
        m.addLayer({ id: "lines", type: "line", source: "lines", layout: { "line-cap": "round" }, paint: { "line-color": "#ffd21f", "line-width": 3, "line-dasharray": [2.4, 2.4] } });
        // The way goes under the street names, so you can still read them.
        const line = (id: string, source: string, color: string, width: number, more = {}) => m.addLayer({ id, type: "line", source, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": ["interpolate", ["linear"], ["zoom"], 12, width * 0.6, 17, width * 1.7], ...more } as any }, "road-name");
        if (!now.current.drive) { line("route-edge", "route", "#141414", 11); line("route", "route", "#ffd21f", 6.5, { "line-color": ["match", ["get", "lv"], 1, "#ff8a1f", 2, "#f0372b", "#ffd21f"] }); line("route-flow", "route", "#ffffff", 2, { "line-dasharray": [0, 4, 3] }); }
        // Every place in Cebu. MapLibre drops the ones that would overlap, the least important first.
        for (const k of groupList) { m.addImage(k, disc(k, false), { pixelRatio: 2 }); m.addImage(`${k}-big`, disc(k, true), { pixelRatio: 2 }); }
        const dark = now.current.drive ? now.current.drive.light === "night" : now.current.mood === "night", words = (color: string) => ({ "text-color": color, "text-halo-color": dark ? "#1d1d1d" : "#ffffff", "text-halo-width": 1.5 });
        const label = (size: number, off: number, more = {}): any => ({ "icon-image": ["get", "icon"], "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": size, "text-max-width": 8.5, "text-variable-anchor": ["left", "right", "top"], "text-radial-offset": off, "text-justify": "auto", "text-optional": true, "icon-padding": ["interpolate", ["linear"], ["zoom"], 13, 16, 17, 3], "text-padding": 5, "symbol-sort-key": ["get", "rank"], ...more });
        m.addLayer({ id: "places", type: "symbol", source: "places", layout: label(12, 1.15), paint: words(dark ? "#d9d9d6" : "#4a4a48") });
        m.addLayer({ id: "hits", type: "symbol", source: "hits", layout: label(13, 1.4, { "text-font": ["Noto Sans Bold"], "icon-allow-overlap": true }), paint: words(dark ? "#ffffff" : "#141414") });
        // Places on Dapit without a price: the same small icons as the rest, in yellow, with a bolder name.
        for (const k of kindList) m.addImage(`kind-${k}`, sign(kinds[k].icon, 52, "#ffd21f", "#141414"), { pixelRatio: 2 });
        m.addLayer({ id: "named", type: "symbol", source: "named", layout: label(12.5, 1.25, { "text-font": ["Noto Sans Bold"], "icon-padding": 3 }), paint: words(dark ? "#ffffff" : "#141414") });
        // Price tags are not part of the map picture. These see-through boxes keep names from hiding under them.
        m.addImage("hole", new ImageData(112, 72), { pixelRatio: 2 });
        m.addLayer({ id: "holes", type: "symbol", source: "holes", layout: { "icon-image": "hole", "icon-anchor": "bottom", "icon-allow-overlap": true } });
        m.addImage("hole-big", new ImageData(340, 190), { pixelRatio: 2 });
        m.addLayer({ id: "chosen", type: "symbol", source: "chosen", layout: { "icon-image": "hole-big", "icon-offset": [0, -8], "icon-allow-overlap": true } });
        for (const [k, path] of Object.entries(roadIcons)) m.addImage(`road-${k}`, sign(path, 64, k === "traffic" || k === "works" ? "#ff8a1f" : "#f0372b", "#ffffff"), { pixelRatio: 2 });
        m.addLayer({ id: "signs", type: "symbol", source: "signs", layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": true } });
        if (now.current.drive) walls(m, now.current.drive.light);
        styled.current = true; setReady((n) => n + 1);
      });
      m.on("error", (e: any) => { if (e.sourceId === "streets" || /openfreemap/.test(String(e.error?.message ?? e.error?.url ?? ""))) setProblem((p) => p || "streets"); });
      m.on("sourcedata", (e: any) => { if (e.sourceId === "streets" && e.tile) setProblem(""); });
      m.on("dragstart", (e: any) => { if (e.originalEvent) now.current.onDrag?.(); });
      const spots = ["named", "hits", "places", "landmark"], under = (p: any) => m.queryRenderedFeatures([[p.x - 5, p.y - 5], [p.x + 5, p.y + 5]], { layers: spots.filter((id) => m.getLayer(id)) })[0];
      let held = 0, heldAt = 0;
      m.on("click", (e) => {
        if (performance.now() - heldAt < 700) return; // this was a long press
        if (now.current.onTap) return now.current.onTap(e.lngLat);
        const f = under(e.point);
        if (f?.layer.id === "named") return now.current.onPick?.(String(f.properties.id));
        if (!f || !now.current.onSpot || f.geometry.type !== "Point") return;
        const p: any = f.properties, [lng, lat] = f.geometry.coordinates;
        now.current.onSpot!({ id: p.id, name: p.name ?? p["name:en"] ?? "Place", type: p.type ?? (p.subclass ?? p.class), lat, lng });
      });
      // Pointing at a place with a photo shows the photo, only then.
      const card = document.createElement("div"), img = document.createElement("img"), title = document.createElement("b"); card.className = "peek"; img.alt = ""; card.append(img, title);
      const peek = new ml.Marker({ element: card, anchor: "bottom", offset: [0, -16] }); let peeked = "";
      m.on("mousemove", (e) => {
        if (now.current.onTap || !styled.current) return;
        const f = under(e.point); m.getCanvas().style.cursor = f && (now.current.onSpot || f.layer.id === "named") ? "pointer" : "";
        const l = f?.layer.id === "named" ? now.current.listings?.find((x) => x.id === f.properties.id) : undefined, src = l && pictureUrl(l);
        if (l && src && peeked !== l.id) { peeked = l.id; img.src = src; title.textContent = l.title; peek.setLngLat([l.lng, l.lat]).addTo(m); }
        if (!src && peeked) { peeked = ""; peek.remove(); }
      });
      m.on("mouseout", () => { peeked = ""; peek.remove(); }); m.on("movestart", () => { peeked = ""; peek.remove(); });
      m.on("contextmenu", (e) => { if (!now.current.onTap) { clearTimeout(held); heldAt = performance.now(); now.current.onPress?.(e.lngLat); } });
      const letGo = () => clearTimeout(held);
      m.on("touchstart", (e) => { letGo(); if (e.points.length === 1 && now.current.onPress && !now.current.onTap) held = window.setTimeout(() => { heldAt = performance.now(); now.current.onPress?.(e.lngLat); }, 550); });
      for (const what of ["touchend", "touchcancel", "movestart", "zoomstart"] as const) m.on(what, letGo);
      m.on("move", () => tidySoon());
      m.on("moveend", () => { tidy(); loadPlaces(); now.current.onMoved?.(); });
      m.once("load", () => { setTimeout(() => box.current?.querySelector(".maplibregl-compact-show")?.classList.remove("maplibregl-compact-show"), 7000); // the credits fold into the small i button
         m.dragRotate[now.current.tall ? "enable" : "disable"](); now.current.onReady?.(); });
      map.current = m;
    }).catch(() => setProblem("map"));
    return () => { gone = true; map.current?.remove(); map.current = null; scene.current = null; pins.current.clear(); setReady(0); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({
    goTo: (p, zoom) => map.current?.easeTo({ center: [p.lng, p.lat], zoom: zoom ?? Math.max(map.current.getZoom(), 14.5), duration: calm() ? 0 : 900, essential: true, offset: [(space().left - space().right) / 2, (space().top - space().bottom) / 2] }),
    zoom: (by) => { const m = map.current; if (m) m.easeTo({ zoom: m.getZoom() + by, duration: calm() ? 0 : 300, essential: true }); },
    fly: (p, zoom, seconds = 2.2) => {
      const m = map.current;
      if (!m) return;
      const s = space(), t = now.current.tall;
      m.flyTo({ center: [p.lng, p.lat], zoom, pitch: t ? 55 : 0, bearing: t ? m.getBearing() : 0, duration: calm() ? 0 : seconds * 1000, curve: 1.3, essential: true, offset: [(s.left - s.right) / 2, (s.top - s.bottom) / 2] });
    },
    ripple: (p, km, times = 2) => { if (!calm()) { rings.current = { p, km, times, from: performance.now() }; moveRings(); } },
    fit: (points) => {
      const m = map.current, ml = lib.current;
      if (!m || !ml || !points.length) return;
      const b = new ml.LngLatBounds();
      points.forEach((p) => b.extend(p));
      const s = space(), old = m.getPadding();
      if (old.top || old.left) m.setPadding({ top: 0, left: 0, bottom: 0, right: 0 }); // left over from driving
      m.fitBounds(b, { padding: { top: s.top + 52, left: s.left + 60, bottom: s.bottom + 44, right: s.right + (m.getContainer().clientWidth > 820 ? 150 : 60) }, duration: calm() ? 0 : 1100, essential: true, maxZoom: 16.5, pitch: now.current.tall ? 58 : 0, bearing: now.current.tall ? m.getBearing() : 0 });
    },
    box: () => { const b = map.current?.getBounds(); return b ? [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] : null; },
    center: () => { const p = map.current?.getCenter(); return p ? { lat: p.lat, lng: p.lng } : null; },
    route: (line, levels = [], turns = []) => {
      way.current = line && { line, shown: calm() ? 1e9 : 0, passed: 0, total: lengthOf(line), levels, turns };
      paintWay(); if (line) scene.current?.way(line, levels, turns);
    },
    passed: (meters) => { if (way.current) way.current.passed = meters; },
    ride: (p) => { if (p) scene.current?.move(p.along, p, p.speed); },
    camera: ({ lng, lat, zoom, pitch, bearing }) => {
      const m = map.current;
      if (m) m.jumpTo({ center: [lng, lat], zoom, pitch, bearing, padding: { ...space(), top: space().top + m.getContainer().clientHeight * 0.4 } });
    },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  /* The way: grows in, then little dashes keep flowing along it. */
  const lineData = (c: [number, number][]) => (c.length > 1 ? feature({ type: "LineString", coordinates: c }) : empty);
  function paintWay() {
    const w = way.current;
    if (!w) { draw("route", empty); return; }
    // One piece for every stretch of traffic, so clear, slow and heavy parts have their own color.
    const parts = w.levels.length ? w.levels : [{ from: 0, to: w.total, level: 0 as Level }], until = Math.min(w.shown, w.total);
    draw("route", { type: "FeatureCollection", features: parts.filter((p) => p.from < until).map((p) => { const a = pointAt(w.line, p.from), b = pointAt(w.line, Math.min(p.to, until)); return { type: "Feature", properties: { lv: p.level }, geometry: { type: "LineString", coordinates: [[a.lng, a.lat], ...w.line.slice(a.index, b.index), [b.lng, b.lat]] } }; }) });
  }
  useEffect(() => {
    if (!ready) return;
    paintWay();
    let raf = 0, last = 0, step = -1;
    const flow = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const w = way.current, m = map.current;
      if (!w || !m || calm() || now.current.drive) return;
      if (w.shown < w.total) { w.shown += Math.max(20, w.total / 45); paintWay(); }
      const s = Math.floor(t / 70) % flow.length;
      if (s !== step && t - last > 60 && styled.current) { step = s; last = t; m.setPaintProperty("route-flow", "line-dasharray", flow[s]); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Name boards: start, end, and the landmark Dapi is talking about. */
  useEffect(() => {
    const m = map.current, ml = lib.current;
    if (!ready || !m || !ml) return;
    const made = (marks ?? []).map((k) => {
      const el = document.createElement("div"), board = document.createElement("span");
      el.className = `mark is-${k.tone}`; board.textContent = k.text; el.append(board);
      return new ml.Marker({ element: el, anchor: "bottom" }).setLngLat([k.lng, k.lat]).addTo(m);
    });
    return () => made.forEach((x) => x.remove());
  }, [marks, ready]);

  /* 2. Price pins. When two would overlap, the lower-ranked one shrinks to a dot. */
  const timer = useRef(0), held = useRef("");
  const tidySoon = () => { if (!timer.current) timer.current = window.setTimeout(() => { timer.current = 0; tidy(); }, 90); };
  function tidy() {
    const m = map.current;
    if (!m) return;
    const { activeId, listings, places, notes } = now.current;
    // Your own places keep their spot first, so a price never covers "Home".
    const taken: { x: number; y: number; h: number }[] = (places ?? []).map((p) => { const { x, y } = m.project([p.lng, p.lat]); return { x, y: y + 33, h: 34 }; });
    for (const n of notes ?? []) { const { x, y } = m.project([n.lng, n.lat]); taken.push({ x, y: y + 17, h: 34 }); }
    const order = [...(listings ?? [])].sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId)), tags: Point[] = [];
    for (const l of order) {
      const p = pins.current.get(l.id);
      if (!p) continue;
      const { x, y } = m.project([p.at.lng, p.at.lat]), crowded = taken.some((t) => Math.abs(t.x - x) < 56 && Math.abs(t.y - y) < t.h);
      if (!crowded) { taken.push({ x, y, h: 30 }); tags.push(p.at); }
      p.el.classList.toggle("dot", crowded);
      p.el.classList.toggle("on", l.id === activeId);
      p.el.style.zIndex = l.id === activeId ? "3" : crowded ? "1" : "2";
    }
    const spots = tags.map((t) => t.lng.toFixed(5) + t.lat.toFixed(5)).join();
    if (spots !== held.current) { held.current = spots; draw("holes", { type: "FeatureCollection", features: tags.map((t) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [t.lng, t.lat] } })) }); }
  }
  useEffect(() => {
    const m = map.current, ml = lib.current;
    if (!ready || !m || !ml) return;
    held.current = "-"; // a new look starts empty
    const priced = (listings ?? []).filter((l) => l.priceMin != null), rest = (listings ?? []).filter((l) => l.priceMin == null);
    draw("named", { type: "FeatureCollection", features: rest.map((l, i) => ({ type: "Feature", properties: { id: l.id, name: l.title, icon: `kind-${l.kind}`, rank: i }, geometry: { type: "Point", coordinates: [l.lng, l.lat] } })) });
    const keep = new Set(priced.map((l) => l.id));
    for (const [id, p] of pins.current) if (!keep.has(id)) { p.marker.remove(); pins.current.delete(id); }
    // New signs land in a wave: the ones nearest to the middle of the screen first.
    const mid = { x: m.getContainer().clientWidth / 2, y: m.getContainer().clientHeight / 2 };
    for (const l of priced) {
      let p = pins.current.get(l.id);
      if (!p) {
        const el = document.createElement("button");
        el.type = "button";
        // The board inside the button moves. The button itself is placed by the map and must stay still.
        const board = document.createElement("span");
        const spot = m.project([l.lng, l.lat]);
        board.style.setProperty("--wait", `${Math.min(900, Math.round(Math.hypot(spot.x - mid.x, spot.y - mid.y) * 0.9))}ms`);
        el.append(board);
        el.addEventListener("click", (e) => { e.stopPropagation(); now.current.onPick?.(l.id); });
        p = { el, at: l, marker: new ml.Marker({ element: el, anchor: "bottom" }).setLngLat([l.lng, l.lat]).addTo(m) };
        pins.current.set(l.id, p);
      }
      p.at = l;
      p.marker.setLngLat([l.lng, l.lat]);
      p.el.classList.add("pin", l.kind);
      p.el.firstElementChild!.textContent = pinText(l);
      p.el.setAttribute("aria-label", `${l.title}, ${pinText(l)}`);
    }
    tidy(); loadPlaces();
  }, [listings, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { tidy(); }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  /* 3. The chosen area, the shape being drawn, and your own places. */
  useEffect(() => {
    if (!ready || !map.current) return;
    if (area?.type !== "circle") { draw("area", area?.type === "shape" ? feature({ type: "Polygon", coordinates: [[...area.points, area.points[0]]] }) : empty); return; }
    // A circle opens from its middle, like a drop of water.
    let raf = 0; const from = performance.now();
    const open = (t: number) => {
      const k = calm() ? 1 : Math.min(1, (t - from) / 750), e = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // goes a little too far, then settles
      draw("area", feature({ type: "Polygon", coordinates: [circle(area, Math.max(0.01, area.km * e))] }));
      if (k < 1) raf = requestAnimationFrame(open);
    };
    raf = requestAnimationFrame(open);
    return () => cancelAnimationFrame(raf);
  }, [area, ready]);
  useEffect(() => {
    if (!ready || !map.current) return;
    const d = drawing ?? [];
    draw("draw", {
      type: "FeatureCollection",
      features: [
        ...d.map((p) => ({ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: p } })),
        ...(d.length > 1 ? [{ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: d.length > 2 ? [...d, d[0]] : d } }] : []),
      ],
    });
    map.current.getCanvas().style.cursor = drawing || onTap ? "crosshair" : "";
  }, [drawing, onTap, ready]);
  useEffect(() => {
    const m = map.current, ml = lib.current;
    if (!ready || !m || !ml) return;
    const made = (places ?? []).map((p) => {
      const el = document.createElement("div");
      el.className = "myplace";
      el.textContent = p.label;
      return new ml.Marker({ element: el, anchor: "top", offset: [0, 3] }).setLngLat([p.lng, p.lat]).addTo(m);
    });
    tidy();
    return () => made.forEach((x) => x.remove());
  }, [places, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  /* 4. Day or night, flat, 3D or driving. */
  useEffect(() => {
    if (!map.current || !ready || drawn.current === look) return;
    drawn.current = look;
    styled.current = false; // everything below waits, and runs again when the new look is in
    scene.current = null; map.current.setStyle(styleOf(), { diff: false });
  }, [look, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !styled.current || !drive) return;
    let gone = false;
    // The 3D library is large, so it only comes when somebody drives.
    import("@/lib/scene").then(({ makeScene }) => {
      if (gone || !styled.current || m !== map.current) return;
      if (m.getLayer("scene")) m.removeLayer("scene");
      const s = (scene.current = makeScene(m, drive.light, drive.ride, calm())); m.addLayer(s.layer, "road-name");
      if (way.current) s.way(way.current.line, way.current.levels, way.current.turns);
    });
    return () => { gone = true; };
  }, [ready, drive?.light, drive?.ride]); // eslint-disable-line react-hooks/exhaustive-deps
  // The name, the bar and the buttons on the map follow its light.
  useEffect(() => { if (tall) return; document.documentElement.dataset.map = mood; return () => { delete document.documentElement.dataset.map; }; }, [mood, tall]);
  // The driving view watches its own speed. On a slow computer it draws a bit less sharp, so it keeps moving smoothly.
  useEffect(() => {
    const m = map.current; if (!m || !ready || !drive) return;
    let raf = 0, from = 0, n = 0, ratio = Math.min(devicePixelRatio, 2);
    const count = (t: number) => {
      raf = requestAnimationFrame(count); if (document.hidden) { from = 0; return; }
      if (!from) { from = t; n = 0; return; } n++;
      if (t - from < 2500) return;
      const fps = (n * 1000) / (t - from); from = 0;
      if (fps < 26 && ratio > 0.7) { ratio = ratio > 1.25 ? 1.25 : ratio > 1 ? 1 : 0.7; m.setPixelRatio(ratio); }
    };
    const wait = setTimeout(() => { raf = requestAnimationFrame(count); }, 2500);
    return () => { clearTimeout(wait); cancelAnimationFrame(raf); m.setPixelRatio(Math.min(devicePixelRatio, 2)); };
  }, [ready, !!drive]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready) draw("signs", { type: "FeatureCollection", features: (signs ?? []).map((r) => ({ type: "Feature", properties: { icon: `road-${r.kind}` }, geometry: { type: "Point", coordinates: [r.lng, r.lat] } })) }); }, [signs, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // Live traffic turns the yellow line in the road orange or red.
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !styled.current || !flow || drive || m.getSource("flow")) return;
    m.addSource("flow", { type: "vector", tiles: [`${location.origin}/api/flow/{z}/{x}/{y}`], minzoom: 10, maxzoom: 14, attribution: "© TomTom" });
    m.addLayer({ id: "flow", type: "line", source: "flow", "source-layer": "Traffic flow", filter: ["<", ["get", "traffic_level"], 0.75], layout: { "line-cap": "round" }, paint: { "line-color": ["step", ["get", "traffic_level"], "#f0372b", 0.4, "#ff8a1f"], "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.4, 16, 5] } }, "road-name");
  }, [flow, ready, look]); // eslint-disable-line react-hooks/exhaustive-deps
  const tilted = useRef(false);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !styled.current || now.current.drive) return;
    m.setLayoutProperty("tall", "visibility", tall ? "visible" : "none");
    m.setLayoutProperty("building", "visibility", tall ? "none" : "visible");
    if (tall === tilted.current) return;
    tilted.current = tall;
    if (tall) { m.dragRotate.enable(); m.touchZoomRotate.enableRotation(); if (m.getPitch() < 30) m.easeTo({ pitch: 60, bearing: -22, zoom: Math.max(m.getZoom(), 14.6), duration: calm() ? 0 : 1400, essential: true }); }
    else { m.dragRotate.disable(); m.touchZoomRotate.disableRotation(); m.easeTo({ pitch: 0, bearing: 0, duration: calm() ? 0 : 900, essential: true }); }
  }, [tall, ready]);

  /* Rings on the ground: when you open a place, and when an area is searched. */
  const rings = useRef<{ p: Point; km: number; times: number; from: number } | null>(null), ringFrame = useRef(0);
  function moveRings() {
    cancelAnimationFrame(ringFrame.current);
    const step = (t: number) => {
      const r = rings.current;
      if (!r || !map.current) return;
      const long = 1500, age = t - r.from;
      const features = Array.from({ length: r.times }, (_, i) => (age - i * 420) / long).filter((k) => k > 0 && k < 1)
        .map((k) => ({ type: "Feature" as const, properties: { o: (1 - k) * 0.9, w: 7 * (1 - k) + 1 }, geometry: { type: "LineString" as const, coordinates: circle(r.p, Math.max(0.004, r.km * (1 - (1 - k) ** 2.4))) } }));
      draw("rings", { type: "FeatureCollection", features });
      if (age < long + r.times * 420) ringFrame.current = requestAnimationFrame(step); else rings.current = null;
    };
    ringFrame.current = requestAnimationFrame(step);
  }
  useEffect(() => () => cancelAnimationFrame(ringFrame.current), []);

  /* The border of the chosen area walks like ants. */
  useEffect(() => {
    if (!ready || !area) return;
    const walk = [[0, 1.5, 2], [0.5, 1.5, 1.5], [1, 1.5, 1], [1.5, 1.5, 0.5], [2, 1.5], [0, 0.5, 2, 1], [0, 1, 2, 0.5]];
    let i = 0;
    const t = setInterval(() => { const m = map.current; if (m && styled.current && !calm() && !document.hidden) m.setPaintProperty("area-line", "line-dasharray", walk[i++ % walk.length]); }, 90);
    return () => clearInterval(t);
  }, [area, ready]);

  /* Every place in Cebu: asks the server for the part of the map you see, each time the map stops moving. */
  const loading = useRef<AbortController>(undefined), asked = useRef([0, 0]);
  // Already on Dapit with its own page? Then it is not drawn a second time.
  const letters = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  const twice = (name: string, lng: number, lat: number) => (now.current.listings ?? []).some((l) => Math.abs(l.lng - lng) < 0.004 && Math.abs(l.lat - lat) < 0.004 && (letters(l.title).includes(letters(name)) || letters(name).includes(letters(l.title))));
  function loadPlaces() {
    const m = map.current;
    loading.current?.abort();
    if (!m || !now.current.atlas || !m.getSource("places")) return;
    const c = m.getCenter(); if (now.current.drive) { if (Math.hypot(c.lng - asked.current[0], c.lat - asked.current[1]) < 0.0018) return; asked.current = [c.lng, c.lat]; } else asked.current = [0, 0];
    const z = now.current.drive ? 17 : m.getZoom(), b = now.current.drive ? { getWest: () => c.lng - 0.0045, getEast: () => c.lng + 0.0045, getSouth: () => c.lat - 0.0045, getNorth: () => c.lat + 0.0045 } : m.getBounds(), dx = (b.getEast() - b.getWest()) * 0.12, dy = (b.getNorth() - b.getSouth()) * 0.12;
    if (z < 11.5) { draw("places", empty); return; }
    const ask = (loading.current = new AbortController());
    fetch(`/api/atlas/box?z=${z.toFixed(1)}&box=${[b.getWest() - dx, b.getSouth() - dy, b.getEast() + dx, b.getNorth() + dy].map((n) => n.toFixed(4)).join(",")}`, { signal: ask.signal }).then((r) => r.json())
      .then((d: { places: [string, string, Group, number, number, number][] }) => draw("places", { type: "FeatureCollection", features: d.places.filter(([, name, , lng, lat]) => !twice(name, lng, lat)).map(([id, name, group, lng, lat, rank]) => ({ type: "Feature", properties: { id, name, icon: group, rank }, geometry: { type: "Point", coordinates: [lng, lat] } })) })).catch(() => {});
  }
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !styled.current) return;
    m.setLayoutProperty("landmark", "visibility", atlas ? "none" : "visible");
    asked.current = [0, 0]; loadPlaces();
  }, [atlas, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !styled.current) return;
    draw("hits", { type: "FeatureCollection", features: (hits ?? []).map((s, i) => ({ type: "Feature", properties: { id: s.id, name: s.name, type: s.type, icon: `${s.group}-big`, rank: i }, geometry: { type: "Point", coordinates: [s.lng, s.lat] } })) });
    // While you look at results, the other places step back.
    const quiet = (hits?.length ?? 0) > 1 ? 0.35 : 1; m.setPaintProperty("places", "icon-opacity", quiet); m.setPaintProperty("places", "text-opacity", quiet);
  }, [hits, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current, ml = lib.current;
    if (!ready || !m || !ml || !styled.current) return;
    // The open place has its own big pin, so its small icon steps aside.
    for (const id of ["places", "hits", "named"]) m.setFilter(id, chosen ? ["!=", ["get", chosen.id ? "id" : "name"], chosen.id ?? chosen.name] : null);
    draw("chosen", chosen ? feature({ type: "Point", coordinates: [chosen.lng, chosen.lat] }) : empty);
    if (!chosen) return;
    const el = document.createElement("div"), name = document.createElement("b"); el.className = "chosenpin";
    el.innerHTML = '<svg viewBox="0 0 40 50" width="40" height="50" aria-hidden="true"><path d="M20 2a17 17 0 0 1 17 17c0 12-17 29-17 29S3 31 3 19A17 17 0 0 1 20 2z" fill="#141414" stroke="#fff" stroke-width="2.5"/><circle cx="20" cy="19" r="7" fill="#ffd21f"/></svg>'; // our own drawing, no user text in it
    name.textContent = chosen.name; el.append(name);
    const mk = new ml.Marker({ element: el, anchor: "bottom" }).setLngLat([chosen.lng, chosen.lat]).addTo(m);
    return () => { mk.remove(); };
  }, [chosen?.lat, chosen?.lng, chosen?.name, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  /* 5. Street notes and trips. */
  useEffect(() => {
    const m = map.current, ml = lib.current;
    if (!ready || !m || !ml) return;
    const made = (notes ?? []).map((n) => {
      const k = noteKinds[n.kind] ?? noteKinds.tip, el = document.createElement("button");
      el.type = "button";
      el.className = `streetnote ${k.good ? "good" : "watch"}`;
      el.setAttribute("aria-label", `Street note: ${k.label}`);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      svg.setAttribute("viewBox", "0 0 24 24"); path.setAttribute("d", k.icon); svg.append(path); el.append(svg);
      el.addEventListener("click", (e) => { e.stopPropagation(); now.current.onNote?.(n.id); });
      return new ml.Marker({ element: el }).setLngLat([n.lng, n.lat]).addTo(m);
    });
    tidy();
    return () => made.forEach((x) => x.remove());
  }, [notes, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready || !map.current) return;
    draw("lines", lines?.length ? feature({ type: "MultiLineString", coordinates: lines }) : empty);
  }, [lines, ready]);

  /* 6. One draggable pin for forms. */
  const lone = useRef<Marker | null>(null);
  useEffect(() => {
    const m = map.current, ml = lib.current;
    if (!ready || !m || !ml) return;
    if (!pin) { lone.current?.remove(); lone.current = null; return; }
    if (!lone.current) {
      const mk = new ml.Marker({ color: "#141414", draggable: !!onPin }).setLngLat([pin.lng, pin.lat]).addTo(m);
      mk.on("dragend", () => now.current.onPin?.(mk.getLngLat()));
      lone.current = mk;
    } else lone.current.setLngLat([pin.lng, pin.lat]);
  }, [pin, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { lone.current = null; }, []);

  return (
    <div className={`mapbox${drawing || (onTap && !pin && listings) ? " busy" : ""}${(drive ? drive.light === "night" : mood === "night") ? " night" : ""}${drive ? ` driving ${drive.light}` : ""}`}>
      <div ref={box} className="mapcanvas" role="region" aria-label={label} />
      {drive && <div className="haze" aria-hidden />}
      {problem === "streets" && <p className="mapnote">Streets could not load. Check your internet connection. Pins still work.</p>}
      {problem === "map" && <p className="mapnote">This browser cannot draw the map. The list still works.</p>}
    </div>
  );
}
