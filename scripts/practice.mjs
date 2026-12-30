// Starts Dapit with made-up people and places, in its own database (.data-practice). Your real data is not touched.
import { spawn } from "node:child_process";
import "./copy-map-worker.mjs";
spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev"], { stdio: "inherit", env: { ...process.env, DATABASE_URL: "", DAPIT_PRACTICE: "1" } }).on("exit", (code) => process.exit(code ?? 0));
