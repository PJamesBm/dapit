import "server-only";
import { site } from "./site";

// The weather comes from MET Norway (api.met.no): free, worldwide, also for businesses, as long as we name them.
// Their rules: say who you are, use at most 4 decimals, and keep an answer until it expires.
export type Hour = { at: number; temp: number; rain: number; sky: "clear" | "cloud" | "rain" | "storm" };
const store = ((globalThis as any).__weather ??= new Map()) as Map<string, { until: number; hours: Hour[]; busy?: Promise<Hour[]> }>;

export async function weatherAt(lat: number, lng: number): Promise<Hour[]> {
  const key = `${lat.toFixed(1)},${lng.toFixed(1)}`, old = store.get(key); // squares of about 11 km are plenty for rain
  if (old && old.until > Date.now()) return old.hours;
  if (old?.busy) return old.hours.length ? old.hours : old.busy;
  const busy = (async () => {
    const res = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${key.split(",")[0]}&lon=${key.split(",")[1]}`, { headers: { "User-Agent": `${site.name}/0.8 ${process.env.SITE_URL || ""} ${process.env.CONTACT_EMAIL || "localhost test"}`.replace(/\s+/g, " ") }, signal: AbortSignal.timeout(7000) });
    if (!res.ok) throw new Error(`The weather service answered ${res.status}`);
    const list = (await res.json()).properties.timeseries as any[];
    const hours = list.slice(0, 30).filter((t) => t.data.next_1_hours).map((t): Hour => {
      const code = String(t.data.next_1_hours.summary.symbol_code), rain = Number(t.data.next_1_hours.details.precipitation_amount ?? 0);
      return { at: Date.parse(t.time), temp: Math.round(t.data.instant.details.air_temperature), rain, sky: /thunder/.test(code) ? "storm" : /rain|sleet/.test(code) ? "rain" : /cloudy|fog/.test(code) && !/partly/.test(code) ? "cloud" : "clear" };
    });
    const until = Math.max(Date.now() + 30 * 60_000, Math.min(Date.parse(res.headers.get("expires") ?? "") || 0, Date.now() + 2 * 3600_000));
    store.set(key, { until, hours }); if (store.size > 200) store.delete(store.keys().next().value!);
    return hours;
  })();
  store.set(key, { until: 0, hours: old?.hours ?? [], busy });
  // No answer? Then no weather, for five minutes. Directions must never wait for it.
  return busy.catch(() => { store.set(key, { until: Date.now() + 5 * 60_000, hours: old?.hours ?? [] }); return old?.hours ?? []; });
}
export const rainyAt = (hours: Hour[]) => (t: number) => (hours.find((h) => t >= h.at && t < h.at + 3600_000)?.rain ?? 0) >= 0.5;
