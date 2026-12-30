import { kmBetween, type Point } from "./geo";
import { walkMinutes } from "./format";
import { monthlyPay } from "./pay";
import { fare } from "./site";
import type { Listing } from "./types";

// "Plan my month": what would life cost if you lived HERE and worked THERE?
export type PlanAsk = {
  income: number | null; // set when you already have a job or an allowance
  to: (Point & { label: string }) | null; // where you go on most days, when you have no job to choose
  meals: number; // meals bought outside, a day
  days: number; // days a week you travel
  other: number; // groceries, load, laundry
  maxMinutes: number; // longest trip you accept, one way
};
export type Plan = {
  room: Listing; job: Listing | null; income: number;
  rent: number; food: number; rides: number; other: number; left: number;
  meal: number; km: number; minutes: number; walk: boolean; oneWay: number;
  near: Listing | null; far: Listing | null; // a cheap place to eat near the room, and near work or school
  missing: string[];
};

const WEEKS = 52 / 12;
const snack = ["Cafe", "Bakery", "Desserts"];
export const fareFor = (km: number) => fare.first4km + Math.ceil(Math.max(0, km - 4)) * fare.perExtraKm;

export function trip(from: Point, to: Point) {
  const straight = kmBetween(from, to), km = straight * 1.3, walk = walkMinutes(straight) <= 20;
  // Riding: about 12 km an hour in city traffic, plus 8 minutes to wait and walk to the stop.
  return { km, walk, minutes: walk ? walkMinutes(straight) : Math.round((km / 12) * 60 + 8), oneWay: walk ? 0 : fareFor(km) };
}

// The three cheapest places for a real meal within 1.2 km. If there are none, the three nearest.
function eatNear(p: Point, food: Listing[]) {
  const by = food.map((l) => ({ l, km: kmBetween(p, l) })).sort((a, b) => a.km - b.km);
  const close = by.filter((x) => x.km <= 1.2);
  const best = (close.length ? close.sort((a, b) => a.l.priceMin! - b.l.priceMin!) : by).slice(0, 3).map((x) => x.l);
  return { best: best[0] ?? null, price: best.length ? Math.round(best.reduce((n, l) => n + l.priceMin!, 0) / best.length) : 0 };
}

export function makePlans(ask: PlanAsk, rooms: Listing[], jobs: Listing[], eats: Listing[]): Plan[] {
  const food = eats.filter((l) => l.priceMin && !l.attrs.cuisines?.every((c) => snack.includes(c)));
  const cache = new Map<string, ReturnType<typeof eatNear>>();
  const around = (l: Point & { id?: string }) => { const k = l.id ?? "to"; if (!cache.has(k)) cache.set(k, eatNear(l, food)); return cache.get(k)!; };
  const goals: { at: Point & { id?: string }; job: Listing | null; income: number }[] = ask.to
    ? [{ at: ask.to, job: null, income: ask.income ?? 0 }]
    : jobs.filter((j) => j.priceMin && j.attrs.jobType !== "One-time" && j.attrs.setup !== "Remote" && !j.underReview).map((j) => ({ at: j, job: j, income: Math.round(monthlyPay(j.priceMin!, j.priceUnit, j.attrs.jobType, j.attrs.hoursWeek)) }));

  const plans: Plan[] = [];
  for (const room of rooms) {
    // Never build a plan on a room that looks like bait: far below the usual price, or reported by several people.
    if (!room.priceMin || room.fair?.tone === "low" || room.underReview) continue;
    const home = around(room);
    for (const g of goals) {
      const t = trip(room, g.at);
      if (t.minutes > ask.maxMinutes) continue;
      const food = Math.round(home.price * ask.meals * 30), rides = Math.round(t.oneWay * 2 * ask.days * WEEKS);
      const has = room.attrs.includes ?? [];
      plans.push({
        room, job: g.job, income: g.income, rent: room.priceMin, food, rides, other: ask.other,
        left: g.income - room.priceMin - food - rides - ask.other, meal: home.price, ...t, near: home.best, far: around(g.at).best,
        missing: [!has.includes("Electricity") && "electricity", !has.includes("Water") && "water", !has.includes("Wi-Fi") && "Wi-Fi", g.job && "taxes and SSS"].filter(Boolean) as string[],
      });
    }
  }
  // Best first: money left, minus a cost for time lost on the road (₱25 for each hour).
  const worth = (p: Plan) => p.left - ((p.minutes * 2 * ask.days * WEEKS) / 60) * 25;
  plans.sort((a, b) => worth(b) - worth(a));
  // Show variety: the same room or job at most three times.
  const seen = new Map<string, number>();
  return plans.filter((p) => {
    const keys = [p.room.id, ...(p.job ? [p.job.id] : [])];
    if (keys.some((k) => (seen.get(k) ?? 0) >= 3)) return false;
    keys.forEach((k) => seen.set(k, (seen.get(k) ?? 0) + 1));
    return true;
  }).slice(0, 24);
}
