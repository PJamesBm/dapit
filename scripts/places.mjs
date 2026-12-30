// Downloads every place in Cebu (shops, schools, hotels, clinics...) and keeps them in data/cebu-places.json.gz
//
//   npm run places
//
// The places come from Overture Maps, a free and open collection made by Meta, Microsoft, Foursquare, Amazon, TomTom and others.
// The whole world is 99 million places in 16 big files. Those files are sorted by area, so this reads the list of
// contents at the end of a file and then downloads only the pieces that touch Cebu.
import { mkdir, rename, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { box, inCebu } from "../lib/cebu.mjs";

const start = process.env.OVERTURE_CATALOG ?? "https://stac.overturemaps.org/catalog.json";
const folder = path.join(process.cwd(), "data"), file = path.join(folder, "cebu-places.json.gz"), note = path.join(folder, "progress.json");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = process.argv.includes("--quiet");

let lastNote = 0;
async function tell(done, text, more = {}) {
  if (!quiet) console.log(`${String(Math.round(done * 100)).padStart(3)}%  ${text}`);
  if (done < 1 && !more.error && Date.now() - lastNote < 400) return;
  lastNote = Date.now();
  await writeFile(note, JSON.stringify({ done, text, at: Date.now(), ...more })).catch(() => {});
}
// The internet hiccups. Everything is tried a few times before giving up.
async function again(what, times = 5) {
  for (let i = 1; ; i++) try { return await what(); } catch (e) { if (i >= times) throw e; await wait(600 * 2 ** i); }
}
const inTime = (work) => { let t; return Promise.race([work, new Promise((_, no) => { t = setTimeout(() => no(new Error("The connection is too slow.")), 120_000); })]).finally(() => clearTimeout(t)); };
const json = (url) => again(async () => { const r = await fetch(url, { signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`${url} answered ${r.status}`); return r.json(); });

const touches = (w, s, e, n) => w <= box.east && e >= box.west && s <= box.north && n >= box.south;
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const tidy = (s, most) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, most);
const link = (s) => (/^https?:\/\/[^\s"'<>]+$/i.test(s ?? "") ? s.slice(0, 160) : "");

async function main() {
  await mkdir(folder, { recursive: true });
  await tell(0, "Looking for the newest places");
  const release = (await json(start)).latest;
  if (!release) throw new Error("The list of releases has changed.");
  const base = new URL(`${release}/places/place/`, start);
  const items = (await json(new URL("collection.json", base))).links.filter((l) => l.rel === "item");
  const files = (await Promise.all(items.map((l) => json(new URL(l.href, base))))).filter((i) => touches(...i.bbox));
  await tell(0.03, `Release ${release}`);

  const found = new Map();
  let part = 0;
  for (const item of files) {
    const size = item.assets.aws["file:size"], from = async (key) => {
      const url = item.assets[key].href, remote = await asyncBufferFromUrl({ url, byteLength: size });
      return { file: remote, metadata: await parquetMetadataAsync(remote) };
    };
    const { file: remote, metadata } = await again(() => from("aws"), 3).catch(() => again(() => from("azure"), 3)); // the same file is kept in two places
    // Which pieces touch Cebu? Each piece says its smallest and largest coordinates.
    const pieces = [];
    let row = 0;
    for (const g of metadata.row_groups) {
      const rows = Number(g.num_rows), range = (n) => { const s = g.columns.find((c) => c.meta_data?.path_in_schema.join(".") === `bbox.${n}`)?.meta_data?.statistics; return [Number(s?.min_value ?? s?.min ?? -Infinity), Number(s?.max_value ?? s?.max ?? Infinity)]; };
      const x = range("xmin"), y = range("ymin");
      if (touches(x[0], y[0], x[1], y[1])) pieces.push([row, row + rows]);
      row += rows;
    }
    let next = 0, ready = 0;
    const worker = async () => {
      for (let i = next++; i < pieces.length; i = next++) {
        const [rowStart, rowEnd] = pieces[i];
        const rows = await again(() => inTime(parquetReadObjects({ file: remote, metadata, compressors, rowStart, rowEnd, columns: ["id", "names", "basic_category", "taxonomy", "confidence", "operating_status", "addresses", "phones", "websites", "socials", "bbox"] })));
        for (const r of rows) keep(r, found);
        await tell(0.05 + 0.9 * ((part + ++ready / pieces.length) / files.length), `${found.size.toLocaleString("en")} places in Cebu so far`);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    part++;
  }
  if (found.size < 50) throw new Error("Almost nothing was found. Nothing was changed.");

  // Kinds and towns repeat thousands of times, so each is written once and then called by its number.
  const kinds = [], towns = [], number = (list, seen, v) => seen.get(v) ?? (seen.set(v, list.push(v) - 1), list.length - 1), seenKinds = new Map(), seenTowns = new Map();
  const places = [...found.values()].sort((a, b) => b.sure - a.sure).map((p) => [p.id, p.name, number(kinds, seenKinds, p.kind), Math.round(p.lng * 1e5), Math.round(p.lat * 1e5), Math.round(p.sure * 100), p.address, number(towns, seenTowns, p.town), p.phone, p.web]);
  await writeFile(file + ".new", gzipSync(JSON.stringify({ release, at: new Date().toISOString(), kinds, towns, places })));
  await rename(file + ".new", file); // swapped in one move, so Dapit never reads half a file
  await tell(1, `Done: ${places.length.toLocaleString("en")} places`, { count: places.length });
}

function keep(r, found) {
  const lng = r.bbox?.xmin, lat = r.bbox?.ymin, name = tidy(r.names?.primary, 90), sure = r.confidence ?? 0;
  // "sure" is how certain Overture is that the place is really there, from 0 to 1.
  if (!name || lng == null || sure < 0.4 || r.operating_status === "permanently_closed" || !inCebu(lng, lat)) return;
  const a = r.addresses?.[0] ?? {};
  // The same shop is often listed twice. Same name within about 100 m: keep the more certain one.
  const key = `${plain(name)}|${Math.round(lng * 1000)}|${Math.round(lat * 1000)}`, old = found.get(key);
  if (old && old.sure >= sure) return;
  found.set(key, { id: String(r.id).replace(/-/g, "").slice(0, 14), name, kind: `${r.basic_category ?? ""}|${r.taxonomy?.primary ?? r.basic_category ?? ""}`, lng, lat, sure, address: tidy(a.freeform, 110), town: tidy(a.locality, 40), phone: tidy(r.phones?.[0], 20).replace(/[^\d+]/g, ""), web: link(r.websites?.[0]) || link(r.socials?.find((s) => /facebook\.com|instagram\.com/i.test(s))) });
}

main().catch(async (e) => { console.error("The places could not be downloaded:", e.message); await tell(0, "", { error: e.message }); process.exitCode = 1; });
