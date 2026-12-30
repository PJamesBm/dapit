"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="page narrow"><h1>This page did not load</h1><p>Something broke on our side. Try again, and if it keeps happening, wait a few minutes.</p><button className="btn" onClick={reset}>Try again</button></main>;
}
