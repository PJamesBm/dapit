import type { Mood } from "./mapStyle";

// Light or dark map. Light is the start, and your choice is remembered on this device.
export function moodNow(): Mood {
  try { return localStorage.getItem("map") === "dark" ? "night" : "day"; } catch { return "day"; }
}

// Where the sun is over Cebu. Good to about a minute, and it needs no internet.
const D = Math.PI / 180;
export function sunAt(t: number, lat = 10.31, lng = 123.9) {
  const d = t / 86400_000 - 10957.5, g = (357.529 + 0.98560028 * d) * D, q = 280.459 + 0.98564736 * d, l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D, e = 23.439 * D;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), h = ((18.697374558 + 24.06570982441908 * d) * 15 + lng) * D - ra;
  const up = Math.asin(Math.sin(lat * D) * Math.sin(dec) + Math.cos(lat * D) * Math.cos(dec) * Math.cos(h));
  return { up: up / D, from: (Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(lat * D) - Math.sin(lat * D) * Math.cos(h)) / D + 360) % 360 }; // degrees above the horizon, and the compass direction
}
export function sunTimes(t: number) {
  const day = Math.floor((t + 8 * 3600_000) / 86400_000) * 86400_000 - 8 * 3600_000; let rise = 0, set = 0;
  for (let m = 1; m < 1440; m++) { const a = sunAt(day + (m - 1) * 60_000).up, b = sunAt(day + m * 60_000).up; if (a < -0.83 && b >= -0.83) rise = day + m * 60_000; if (a >= -0.83 && b < -0.83) set = day + m * 60_000; }
  return { rise, set };
}
