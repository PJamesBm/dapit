import type { Listing, PriceUnit } from "./types";

const number = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 });
export const peso = (n: number) => "₱" + number.format(n);

const units: Record<PriceUnit, string> = { person: "per person", month: "a month", day: "a day", hour: "an hour", once: "" };
export const unitLabel = (u: PriceUnit) => units[u];

type Priced = Pick<Listing, "priceMin" | "priceMax" | "priceUnit"> & { title?: string };
export function priceText(l: Priced) {
  if (l.priceMin == null) return "Price not listed";
  if (l.priceMin === 0 && !l.priceMax) return "Free";
  const range = l.priceMax && l.priceMax > l.priceMin ? `${peso(l.priceMin)} to ${peso(l.priceMax)}` : peso(l.priceMin);
  return range;
}
// The short text on a map pin: ₱4.5k
export function pinText(l: Priced) {
  const n = l.priceMin;
  if (n == null) return l.title ? (l.title.length > 18 ? l.title.slice(0, 17).trimEnd() + "…" : l.title) : ""; // no price: show the name
  if (n === 0) return "Free";
  return n >= 1000 ? "₱" + (n / 1000).toFixed(n % 1000 && n < 100000 ? 1 : 0).replace(/\.0$/, "") + "k" : "₱" + n;
}

export const distanceText = (km: number) => (km < 1 ? `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m` : `${km.toFixed(1)} km`);
// Streets are never straight, so a straight line is stretched by 30%. Walking speed: 4.8 km an hour.
export const walkMinutes = (km: number) => Math.max(1, Math.round(((km * 1.3) / 4.8) * 60));

export function ago(date: string | Date) {
  const s = (Date.now() - new Date(date).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) { const d = Math.floor(s / 86400); return d === 1 ? "yesterday" : `${d} days ago`; }
  return new Date(date).toLocaleDateString("en-PH", { month: "short", year: "numeric", timeZone: "Asia/Manila" });
}
export const monthYear = (date: string | Date) =>
  new Date(date).toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "Asia/Manila" });
export const dayText = (date: string | Date) =>
  new Date(date).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Manila" });
