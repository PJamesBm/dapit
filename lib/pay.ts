import type { PriceUnit } from "./types";

// Turns any pay into a rough monthly amount, so jobs can be compared fairly.
// If the employer gave the hours a week, those are used. If not: 40 hours for full-time, 20 for part-time.
export function monthlyPay(amount: number, unit: PriceUnit, jobType?: string, hoursWeek?: number) {
  if (unit === "month" || unit === "person" || unit === "once") return amount;
  if (jobType === "One-time") return unit === "hour" ? amount * 8 : amount;
  const hours = (hoursWeek ?? (jobType === "Part-time" ? 20 : 40)) * (52 / 12);
  return amount * (unit === "hour" ? hours : hours / 8);
}
