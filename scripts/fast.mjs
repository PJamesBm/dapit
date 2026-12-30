// "npm run fast": builds Dapit once, then runs the finished version. It builds again only when a file changed.
import { spawnSync, spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import "./copy-map-worker.mjs";

const next = ["node_modules/next/dist/bin/next"], mark = path.join(".next", "BUILD_ID");
const newest = (p) => (!existsSync(p) ? 0 : statSync(p).isDirectory() ? Math.max(0, ...readdirSync(p).filter((f) => f !== "maplibre").map((f) => newest(path.join(p, f)))) : statSync(p).mtimeMs);
const built = existsSync(mark) ? statSync(mark).mtimeMs : 0, changed = Math.max(...["app", "components", "lib", "public", "instrumentation.ts", "next.config.ts", "package.json"].map(newest));
if (!built || changed > built) {
  console.log("\nBuilding Dapit. This takes a minute or so, and only happens after a change.\n");
  const r = spawnSync(process.execPath, [...next, "build"], { stdio: "inherit" });
  if (r.status) process.exit(r.status);
}
spawn(process.execPath, [...next, "start"], { stdio: "inherit" }).on("exit", (code) => process.exit(code ?? 0));
