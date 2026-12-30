"use client";
import type { Trip } from "@/lib/nav";
import { roadIcons } from "./MapView";

// The whole trip as one little road, from here (bottom) to there (top). Red is heavy traffic. You move up as you drive.
export function Strip({ trip, along, total }: { trip: Trip; along: number; total: number }) {
  const y = (m: number) => `${Math.max(0, Math.min(100, (m / Math.max(1, total)) * 100))}%`;
  return (
    <div className="roadstrip" role="img" aria-label={`${Math.round((along / Math.max(1, total)) * 100)} percent of the way`}>
      {trip.levels.map((l) => <i key={l.from} className={`l${l.level}`} style={{ bottom: y(l.from), height: y(l.to - l.from) }} />)}
      <span className="gone" style={{ height: y(along) }} />
      {trip.road.filter((r) => r.at > along).map((r) => <svg key={r.id} viewBox="0 0 24 24" className={`roadsign ${r.kind}`} style={{ bottom: y(r.at) }} aria-hidden><path d={roadIcons[r.kind]} /></svg>)}
      <b style={{ bottom: y(along) }} /><em />
    </div>
  );
}
