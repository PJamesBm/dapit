// MapLibre does its heavy work in a separate file (a "worker") that the browser loads by address.
// This copies that file into /public so the address exists. It runs before `dev` and `build`.
import { cpSync, mkdirSync } from "node:fs";
mkdirSync("public/maplibre", { recursive: true });
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  cpSync(`node_modules/maplibre-gl/dist/${file}`, `public/maplibre/${file}`);
}
