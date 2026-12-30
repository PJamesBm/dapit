import { atlasState } from "@/lib/atlas";
// Is the list of places here yet? On your own computer, asking also starts the download.
export const dynamic = "force-dynamic";
export const GET = () => Response.json(atlasState(), { headers: { "Cache-Control": "no-store" } });
