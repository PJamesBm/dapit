import * as T from "three";
import type { CustomLayerInterface, Map as MapLibre } from "maplibre-gl";
import { lengthOf, pointAt } from "./nav";
import { scenes, type Light } from "./mapStyle";
import type { Level } from "./traffic";

/* THE DRIVING SCENE. MapLibre draws the ground, the roads and the houses. This file adds what stands and moves on them:
   your vehicle, the yellow way in your lane, the arrow painted before a turn, trees in the parks, street lamps, and other cars.
   Other cars are not real cars: there are more of them where the traffic is worse, so you can see it instead of reading it. */

export type Ride = "jeepney" | "car" | "motor" | "bike" | "foot";
export type Scene = {
  layer: CustomLayerInterface;
  way: (line: [number, number][], levels: { from: number; to: number; level: Level }[], turns: { at: number; turn: string }[]) => void;
  move: (along: number, at: { lng: number; lat: number; bearing: number }, speed: number) => void;
  dispose: () => void;
};
const M = 6378137, R = Math.PI / 180;
const merc = (lng: number, lat: number) => [(lng + 180) / 360, (1 - Math.asinh(Math.tan(lat * R)) / Math.PI) / 2] as const;
const colors: Record<Level, number> = { 0: 0xffd21f, 1: 0xff8a1f, 2: 0xf0372b };
const chance = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }; // the same number always gives the same luck

/* ---- Models, built from simple blocks. All drawn for Dapit. ---- */
const box = (w: number, l: number, h: number, x: number, y: number, z: number, color: number, glow = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, l, h), new T.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow })); m.position.set(x, y, z + h / 2); return m; };
const wheel = (x: number, y: number, r: number, w = 0.28) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, w, 14), new T.MeshLambertMaterial({ color: 0x161616 })); m.rotation.z = Math.PI / 2; m.position.set(x, y, r); return m; };
function vehicle(kind: Ride, night: boolean) {
  const g = new T.Group(), lamp = night ? 1 : 0.15, Y = 0xffd21f, K = 0x1a1a1a, W = 0xf7f7f2, glass = 0x9fc3d1;
  if (kind === "jeepney") {
    // A long open body, a short nose, a roof rack and a visor, like the ones on every Cebu road.
    g.add(box(2.05, 4.5, 0.75, 0, -0.9, 0.5, Y), box(2.07, 4.5, 0.16, 0, -0.9, 0.82, K), box(2.1, 5.1, 0.14, 0, -0.75, 2.12, W), box(1.7, 1.5, 0.75, 0, 2.05, 0.5, Y), box(1.72, 0.12, 0.42, 0, 2.82, 0.6, 0xd9d9d4), box(2.0, 0.08, 0.62, 0, 1.36, 1.42, glass), box(2.1, 0.5, 0.3, 0, 1.62, 2.02, K));
    for (const y of [-3.1, -2.2, -1.3, -0.4, 0.5, 1.3]) for (const x of [-1, 1]) g.add(box(0.07, 0.07, 0.92, x, y, 1.24, W));
    for (const y of [-2.6, -1.6, -0.6, 0.4]) g.add(box(1.7, 0.09, 0.09, 0, y, 2.36, K)); g.add(box(0.07, 3.6, 0.09, -0.85, -1.1, 2.4, K), box(0.07, 3.6, 0.09, 0.85, -1.1, 2.4, K));
    for (const x of [-0.66, 0.66]) g.add(box(0.3, 0.08, 0.26, x, 2.88, 0.72, 0xfff3c4, lamp), box(0.24, 0.06, 0.24, x * 1.25, -3.17, 0.68, 0xd6281e, night ? 0.9 : 0.3));
    g.add(wheel(-0.92, 1.9, 0.42), wheel(0.92, 1.9, 0.42), wheel(-0.92, -2.1, 0.42), wheel(0.92, -2.1, 0.42));
  } else if (kind === "car") {
    g.add(box(1.8, 4.2, 0.62, 0, 0, 0.36, Y), box(1.56, 2.2, 0.58, 0, -0.25, 0.98, K), box(1.5, 1.9, 0.06, 0, -0.25, 1.54, Y), box(1.82, 4.22, 0.1, 0, 0, 0.42, K));
    for (const x of [-0.62, 0.62]) g.add(box(0.36, 0.08, 0.16, x, 2.1, 0.66, 0xfff3c4, lamp), box(0.36, 0.08, 0.16, x, -2.12, 0.7, 0xd6281e, night ? 0.9 : 0.35));
    g.add(wheel(-0.86, 1.3, 0.35), wheel(0.86, 1.3, 0.35), wheel(-0.86, -1.3, 0.35), wheel(0.86, -1.3, 0.35));
  } else {
    if (kind !== "foot") { const r = kind === "motor" ? 0.33 : 0.36, w = kind === "motor" ? 0.16 : 0.07; g.add(wheel(0, 0.72, r, w), wheel(0, -0.68, r, w)); }
    if (kind === "motor") g.add(box(0.36, 1.15, 0.36, 0, -0.1, 0.42, Y), box(0.34, 0.75, 0.12, 0, -0.42, 0.8, K), box(0.3, 0.2, 0.42, 0, 0.55, 0.62, Y), box(0.76, 0.06, 0.06, 0, 0.42, 1.08, K), box(0.2, 0.06, 0.16, 0, 0.68, 0.86, 0xfff3c4, lamp), box(0.2, 0.06, 0.1, 0, -0.84, 0.72, 0xd6281e, night ? 0.9 : 0.35));
    if (kind === "bike") g.add(box(0.06, 0.95, 0.07, 0, 0.05, 0.72, Y), box(0.06, 0.07, 0.5, 0, -0.32, 0.45, Y), box(0.6, 0.05, 0.05, 0, 0.55, 1.0, K));
    const z = kind === "foot" ? 0 : 0.35, y = kind === "foot" ? 0 : -0.3;
    // Legs, shirt, arms and a round head (with a helmet on a motorcycle).
    g.add(box(0.15, 0.2, 0.78, -0.12, y + (kind === "foot" ? 0.12 : 0.1), z, 0x2b3a55), box(0.15, 0.2, 0.78, 0.12, y - (kind === "foot" ? 0.12 : -0.1), z, 0x2b3a55), box(0.46, 0.26, 0.62, 0, y, z + 0.74, K), box(0.12, kind === "foot" ? 0.14 : 0.62, 0.14, -0.3, y + (kind === "foot" ? 0 : 0.34), z + 1.04, K), box(0.12, kind === "foot" ? 0.14 : 0.62, 0.14, 0.3, y + (kind === "foot" ? 0 : 0.34), z + 1.04, K));
    const head = new T.Mesh(new T.SphereGeometry(kind === "foot" ? 0.15 : 0.18, 16, 12), new T.MeshLambertMaterial({ color: kind === "foot" ? 0xb98a63 : Y })); head.position.set(0, y, z + 1.54); g.add(head);
    if (kind === "foot") g.scale.setScalar(1.5); else g.scale.setScalar(1.35); // a little bigger than real, or you would not find yourself
  }
  // A soft shadow, so it stands on the road and does not float.
  const big = kind === "jeepney" || kind === "car", shade = new T.Mesh(new T.PlaneGeometry(big ? 3.4 : 1.6, big ? 7 : 3), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.32, depthWrite: false, alphaMap: glow(), })); shade.position.z = 0.07; g.add(shade);
  return g;
}
let round: T.Texture | null = null;
// A round spot that fades out, used for shadows and for lamp light.
function glow() {
  if (round) return round;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, "#fff"); r.addColorStop(0.55, "#999"); r.addColorStop(1, "#000"); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (round = new T.CanvasTexture(c));
}
// Many copies of one simple shape, drawn in a single go. That is why hundreds of trees cost almost nothing.
const crowd = (geo: T.BufferGeometry, mat: T.Material, n: number) => { const m = new T.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; return m; };

export function makeScene(map: MapLibre, light: Light, kind: Ride, calm: boolean): Scene {
  const c = scenes[light], night = light === "night", scene = new T.Scene(), camera = new T.Camera(), world = new T.Group(), me = vehicle(kind, light !== "day");
  let renderer: T.WebGLRenderer | null = null, anchor = { lng: 0, lat: 0, x: 0, y: 0, k: 1, along: -1e9 };
  let first = 0, line: [number, number][] = [], levels: { from: number; to: number; level: Level }[] = [], turns: { at: number; turn: string }[] = [], total = 0, along = 0, last = 0, clock = 0, treesAt = "", shownTurn: number | undefined;
  scene.add(world, me, new T.HemisphereLight(night ? 0x8fa3d6 : light === "dusk" ? 0xffd9b8 : 0xffffff, night ? 0x22242c : 0x9a9486, night ? 1.1 : 2.1));
  const sun = new T.DirectionalLight(light === "dusk" ? 0xffb27a : 0xffffff, night ? 0.35 : 1.9); sun.position.set(light === "dusk" ? -80 : 40, 60, light === "dusk" ? 28 : 90); scene.add(sun);

  const wayMat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.94, side: T.DoubleSide }), wayMesh = new T.Mesh(new T.BufferGeometry(), wayMat), edgeMesh = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0x141414, transparent: true, opacity: 0.75, side: T.DoubleSide }));
  const arrows = crowd(chevron(), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }), 90), turnMesh = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }));
  const crowns = crowd(new T.IcosahedronGeometry(2.1, 1), new T.MeshLambertMaterial({ color: new T.Color(c.green).multiplyScalar(night ? 1.1 : 0.72) }), 420), trunks = crowd(new T.CylinderGeometry(0.16, 0.24, 2.6, 6).rotateX(Math.PI / 2).translate(0, 0, 1.3), new T.MeshLambertMaterial({ color: night ? 0x2e2822 : 0x7a5c41 }), 420);
  const bodies = crowd(new T.BoxGeometry(1.75, 4.1, 0.72).translate(0, 0, 0.72), new T.MeshLambertMaterial({ color: 0xffffff }), 170), tops = crowd(new T.BoxGeometry(1.5, 2.1, 0.55).translate(0, -0.2, 1.34), new T.MeshLambertMaterial({ color: night ? 0x15171c : 0x2a2f36 }), 170), tails = crowd(new T.BoxGeometry(1.5, 0.06, 0.16).translate(0, -2.08, 0.8), new T.MeshBasicMaterial({ color: 0xff2a1f }), 170), eyes = crowd(new T.BoxGeometry(1.5, 0.06, 0.14).translate(0, 2.08, 0.74), new T.MeshBasicMaterial({ color: 0xfff2c9 }), 170);
  const poles = crowd(new T.CylinderGeometry(0.07, 0.1, 6.4, 6).rotateX(Math.PI / 2).translate(0, 0, 3.2), new T.MeshLambertMaterial({ color: night ? 0x44474f : 0x8b8d92 }), 90), bulbs = crowd(new T.BoxGeometry(0.9, 0.24, 0.12).translate(0, 0, 6.4), new T.MeshBasicMaterial({ color: night || light === "dusk" ? 0xffe2a0 : 0xe9e9e4 }), 90), pools = crowd(new T.PlaneGeometry(13, 13).translate(0, 0, 0.05), new T.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.3, depthWrite: false, blending: T.AdditiveBlending, map: glow() }), 90);
  world.add(edgeMesh, wayMesh, arrows, turnMesh, crowns, trunks, bodies, tops, tails, eyes, poles, bulbs); if (light !== "day") world.add(pools);
  if (light !== "day") { const beam = new T.Mesh(new T.PlaneGeometry(9, 20).translate(0, 12, 0.09), new T.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.2, depthWrite: false, blending: T.AdditiveBlending, map: glow() })); if (kind !== "foot") me.add(beam); }
  const paint = Array.from({ length: 6 }, (_, i) => new T.Color([0xf4f4f0, 0xb9bcc2, 0x3d4047, 0x9b2c25, 0x30507a, 0xd8d2c2][i]));

  const local = (lng: number, lat: number): [number, number] => { const [x, y] = merc(lng, lat); return [(x - anchor.x) / anchor.k, -(y - anchor.y) / anchor.k]; };
  const levelAt = (m: number): Level => levels.find((l) => m >= l.from && m < l.to)?.level ?? 0;
  // A point on the road, moved to the right by "side" meters. Here we drive on the right.
  const spot = (m: number, side: number) => { const p = pointAt(line, Math.max(0, Math.min(total, m))), [x, y] = local(p.lng, p.lat), a = p.bearing * R; return { x: x + Math.cos(a) * side, y: y - Math.sin(a) * side, turn: -a }; };
  const lane = kind === "foot" ? 3.7 : kind === "bike" ? 2.9 : 1.9, wide = kind === "foot" ? 0.8 : 1.35;

  function ribbon(from: number, to: number, half: number, z: number, side: number, colored: boolean) {
    const pos: number[] = [], col: number[] = [], index: number[] = [], tint = new T.Color(); let n = 0;
    for (let m = from; m <= to; m += 3) {
      const a = spot(m, side - half), b = spot(m, side + half); pos.push(a.x, a.y, z, b.x, b.y, z);
      if (colored) { tint.setHex(colors[levelAt(m)]); col.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b); }
      if (n) index.push(n * 2 - 2, n * 2 - 1, n * 2, n * 2 - 1, n * 2 + 1, n * 2); n++;
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); if (colored) g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.setIndex(index); return g;
  }
  const swap = (m: T.Mesh, g: T.BufferGeometry) => { m.geometry.dispose(); m.geometry = g; m.frustumCulled = false; };
  const dummy = new T.Object3D();
  const stand = (m: T.InstancedMesh, x: number, y: number, turn = 0, size = 1, z = 0) => { if (m.count >= m.instanceMatrix.count) return; dummy.position.set(x, y, z); dummy.rotation.set(0, 0, turn); dummy.scale.setScalar(size); dummy.updateMatrix(); m.setMatrixAt(m.count++, dummy.matrix); };

  // Everything near you is built again every 250 meters. Farther away nothing exists, so a long trip stays as light as a short one.
  function build() {
    if (!line.length) return;
    const p = pointAt(line, along), [x, y] = merc(p.lng, p.lat); anchor = { lng: p.lng, lat: p.lat, x, y, k: 1 / (2 * Math.PI * M * Math.cos(p.lat * R)), along };
    const from = Math.max(0, along - 90), to = Math.min(total, along + 1100);
    first = from; swap(edgeMesh, ribbon(from, to, wide + 0.22, 0.1, lane, false)); swap(wayMesh, ribbon(from, to, wide, 0.14, lane, true));
    for (const m of [poles, bulbs, pools]) m.count = 0;
    if (kind !== "foot") for (let m = Math.ceil(from / 38) * 38; m < Math.min(to, along + 760); m += 38) { const left = Math.round(m / 38) % 2 === 0, s = spot(m, left ? -9.4 : 9.4); stand(poles, s.x, s.y); stand(bulbs, s.x + Math.cos(-s.turn) * (left ? 0.6 : -0.6), s.y, s.turn); stand(pools, s.x, s.y); }
    for (const m of [poles, bulbs, pools]) m.instanceMatrix.needsUpdate = true;
    // The next turn: a big arrow painted on the road.
    const t = turns.find((x) => x.at > along - 6);
    swap(turnMesh, t && t.at - along < 1000 ? ribbonArrow(t.at) : new T.BufferGeometry());
    treesAt = ""; plant();
  }
  function ribbonArrow(at: number) {
    // The body follows the road around the corner, and the head sits at its end.
    const g = ribbon(Math.max(0, at - 16), Math.min(total, at + 11), 0.55, 0.2, lane, false), h = spot(Math.min(total, at + 11), lane), i = g.getAttribute("position").count, pos = Array.from(g.getAttribute("position").array), idx = Array.from(g.getIndex()!.array);
    const fx = Math.sin(-h.turn), fy = Math.cos(-h.turn), rx = fy, ry = -fx; pos.push(h.x - rx * 1.7, h.y - ry * 1.7, 0.2, h.x + rx * 1.7, h.y + ry * 1.7, 0.2, h.x + fx * 3.6, h.y + fy * 3.6, 0.2); idx.push(i, i + 1, i + 2);
    const o = new T.BufferGeometry(); o.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); o.setIndex(idx); return o;
  }
  // Trees grow only where the map says there is green.
  function plant() {
    const p = pointAt(line, along), key = `${p.lng.toFixed(3)},${p.lat.toFixed(3)}`; if (key === treesAt) return;
    const greens = ["landcover", "park"].flatMap((l) => { try { return map.querySourceFeatures("streets", { sourceLayer: l }); } catch { return []; } }).filter((f) => f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon");
    crowns.count = trunks.count = 0; const reach = 0.0042, step = 0.00016;
    const rings = greens.filter((f) => /wood|grass|park|garden|nature|pitch/.test(String(f.properties.class ?? "park"))).flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : (f.geometry as any).coordinates) as [number, number][][][]).map((r) => ({ r: r[0], w: Math.min(...r[0].map((q) => q[0])), e: Math.max(...r[0].map((q) => q[0])), s: Math.min(...r[0].map((q) => q[1])), n: Math.max(...r[0].map((q) => q[1])) }));
    if (rings.length) treesAt = key;
    for (let gx = Math.floor((p.lng - reach) / step); gx * step < p.lng + reach; gx++) for (let gy = Math.floor((p.lat - reach) / step); gy * step < p.lat + reach; gy++) {
      const luck = chance(gx * 7.3 + gy * 3.1); if (luck > 0.5) continue;
      const lng = (gx + chance(gx + gy * 9)) * step, lat = (gy + chance(gy + gx * 5)) * step;
      if (!rings.some((r) => lng > r.w && lng < r.e && lat > r.s && lat < r.n && inside(r.r, lng, lat))) continue;
      const [x, y] = local(lng, lat), size = 0.75 + luck * 1.5; stand(trunks, x, y, 0, size); stand(crowns, x, y, luck * 6, size, 3.9 * size);
    }
    crowns.instanceMatrix.needsUpdate = trunks.instanceMatrix.needsUpdate = true;
  }
  // Other cars. The worse the traffic, the closer together they drive.
  function traffic(t: number) {
    for (const m of [bodies, tops, tails, eyes]) m.count = 0;
    if (kind === "foot") return;
    const gap = 8.5, flow = t * 5, car = (at: number, side: number, back: boolean, id: number) => { const s = spot(at, side), turn = s.turn + (back ? Math.PI : 0), n = bodies.count; for (const m of [bodies, tops, tails, eyes]) stand(m, s.x, s.y, turn); if (bodies.count > n) bodies.setColorAt(n, paint[Math.floor(chance(id * 3.7) * 6)]); };
    for (const back of [false, true]) for (let k = Math.floor((along - 60 - (back ? -flow : flow)) / gap); ; k++) {
      const at = k * gap + (back ? -flow : flow); if (at > Math.min(total, along + 520)) break; if (at < 0 || at < along - 60) continue;
      const lv = levelAt(at), want = lv === 2 ? 0.8 : lv === 1 ? 0.36 : 0.07;
      if (chance(k * (back ? 5.3 : 2.9) + (back ? 77 : 0)) > want || (!back && Math.abs(at - along) < 15)) continue;
      car(at, back ? -2 : lane, back, k + (back ? 9999 : 0));
    }
    for (const m of [bodies, tops, tails, eyes]) m.instanceMatrix.needsUpdate = true; if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  }

  const layer: CustomLayerInterface = {
    id: "scene", type: "custom", renderingMode: "3d",
    onAdd: (_m, gl) => { renderer = new T.WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true }); renderer.autoClear = false; },
    render: (_gl, args: any) => {
      if (!renderer || !line.length) return;
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (!calm) clock += dt;
      traffic(clock);
      // White chevrons run along the way, in the direction you drive.
      arrows.count = 0; for (let m = Math.ceil((along + 9) / 9) * 9 + ((clock * 7) % 9); m < Math.min(total, along + 330); m += 9) { const s = spot(m, lane); stand(arrows, s.x, s.y, s.turn, 1, 0.17); } arrows.instanceMatrix.needsUpdate = true;
      const matrix = new T.Matrix4().fromArray(args.defaultProjectionData.mainMatrix as number[]), k = anchor.k;
      camera.projectionMatrix = matrix.multiply(new T.Matrix4().makeTranslation(anchor.x, anchor.y, 0)).multiply(new T.Matrix4().makeScale(k, -k, k));
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState(); renderer.render(scene, camera);
      if (!calm) map.triggerRepaint();
    },
    onRemove: () => dispose(),
  };
  function dispose() { scene.traverse((o) => { const m = o as T.Mesh; m.geometry?.dispose?.(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x?.dispose?.()); }); renderer = null; }
  return {
    layer, dispose,
    way: (l, lv, t) => { line = l; levels = lv; turns = t; total = lengthOf(l); anchor.along = -1e9; if (along > total) along = 0; build(); },
    move: (m, at, _speed) => {
      along = m; if (!line.length) return;
      const next = turns.find((x) => x.at > along - 6)?.at;
      if (Math.abs(along - anchor.along) > 250 || next !== shownTurn) { shownTurn = next; build(); } else if (!treesAt) plant();
      const [x, y] = local(at.lng, at.lat), a = at.bearing * R; me.position.set(x + Math.cos(a) * lane, y - Math.sin(a) * lane, 0.16); me.rotation.z = -a;
            // What you already drove is taken off the road, so the yellow always starts under your wheels.
      const done = Math.max(0, Math.floor((along - first) / 3)) * 6; for (const w of [wayMesh, edgeMesh]) w.geometry.setDrawRange(done, Infinity);
      if (!calm && _speed > 1) me.position.z = 0.16 + Math.sin(clock * 9) * 0.012; map.triggerRepaint();
    },
  };
}

function chevron() { const s = new T.Shape(); s.moveTo(-0.85, -0.55); s.lineTo(0, 0.35); s.lineTo(0.85, -0.55); s.lineTo(0.85, 0.1); s.lineTo(0, 1); s.lineTo(-0.85, 0.1); s.closePath(); return new T.ShapeGeometry(s); }
function inside(ring: [number, number][], x: number, y: number) { let ok = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok; } return ok; }
