import { cuisines } from "./options";
import { distanceText, peso, walkMinutes } from "./format";
import { kmBetween } from "./geo";
import { monthlyPay } from "./pay";
import type { Listing, Place, Prefs } from "./types";

// The "For you" ranking: this is what makes the map personal.
// It is plain arithmetic on purpose: you can read it, change it, and tell people exactly why something is on top.
export function personalize(l: Listing, places: Place[], prefs: Prefs) {
  const near = places.map((p) => ({ label: p.label, km: kmBetween(p, l) })).sort((a, b) => a.km - b.km)[0] ?? null;
  const reasons: string[] = [];
  let score = 0;

  if (near) {
    // Full 40 points next door, fading to 0 at three times the distance you said you would travel.
    score += 40 * Math.max(0, 1 - near.km / (prefs.maxKm * 3));
    if (near.km <= prefs.maxKm) {
      const min = walkMinutes(near.km);
      reasons.push(min <= 25 ? `About ${min} min walk from ${near.label}` : `${distanceText(near.km)} from ${near.label}`);
    }
  }
  const budget = l.kind === "eat" ? prefs.mealBudget : l.kind === "stay" ? prefs.rentBudget : null;
  if (budget && l.priceMin != null) {
    if (l.priceMin <= budget) { score += 25; reasons.push(`Within your ${peso(budget)} budget`); }
    else score -= Math.min(25, 25 * (l.priceMin / budget - 1));
  }
  if (l.kind === "work" && prefs.minSalary && l.priceMin != null) {
    const monthly = monthlyPay(l.priceMin, l.priceUnit, l.attrs.jobType, l.attrs.hoursWeek);
    if (monthly >= prefs.minSalary) { score += 25; reasons.push(`Pays at least ${peso(prefs.minSalary)} a month`); } else score -= 10;
  }
  const taste = l.attrs.cuisines?.find((c) => prefs.cuisines.includes(c) && cuisines.includes(c));
  if (taste) { score += 20; reasons.push(`${taste}, one of your favorites`); }
  if (l.attrs.jobType && prefs.jobTypes.includes(l.attrs.jobType)) { score += 20; reasons.push(`${l.attrs.jobType}, as you wanted`); }

  // Quality counts for everyone, signed in or not.
  score += l.ratingCount ? (l.ratingAvg! - 3) * 5 * Math.min(1, l.ratingCount / 3) : 0;
  if (l.owner?.verified) score += 5;
  if (l.underReview) score -= 30;
  if (l.fair?.tone === "low") score -= 25; // too cheap to be true should not be on top
  return { nearest: near, match: { score: Math.round(score), reasons } };
}
