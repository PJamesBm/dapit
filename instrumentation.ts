// Runs once when Dapit starts: read the 60,000 places now, so the first person who opens the map does not wait for it.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { warmUp } = await import("./lib/atlas");
  setTimeout(warmUp, 300);
}
