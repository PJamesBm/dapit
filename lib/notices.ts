import "server-only";
import { query } from "./db";
import { fromParams } from "./filters";
import { priceText, unitLabel } from "./format";
import { getListing, searchListings } from "./listings";
import { emptyPrefs } from "./types";

export const notify = (userId: string, text: string, href: string) =>
  query("insert into notices (user_id, text, href) values ($1,$2,$3)", [userId, text.slice(0, 200), href]);

// Runs after someone posts a listing or puts it back on the map: whose alert does it fit?
export async function tellAlerts(listingId: string, ownerId: string) {
  const l = await getListing(listingId, null);
  if (!l) return;
  const alerts = await query(`select a.user_id, a.params from alerts a join users u on u.id = a.user_id and u.status = 'active'
    where a.user_id <> $1 order by a.id limit 5000`, [ownerId]);
  const told = new Set<string>();
  for (const a of alerts) {
    if (told.has(a.user_id)) continue;
    const f = fromParams(new URLSearchParams(a.params));
    if (f.kind !== "all" && f.kind !== l.kind) continue; // cheap check first
    const { total } = await searchListings(f, { id: a.user_id, prefs: emptyPrefs }, listingId);
    if (!total) continue;
    told.add(a.user_id);
    await notify(a.user_id, `New for your alert: ${l.title}, ${priceText(l)}${l.priceMin != null ? " " + unitLabel(l.priceUnit) : ""}`, `/listing/${listingId}`);
  }
}
export async function tellPriceDrop(listingId: string, title: string, from: number, to: number) {
  await query(`insert into notices (user_id, text, href) select user_id, $2, $3 from saves where listing_id = $1`,
    [listingId, `Price drop: ${title} is now ₱${to.toLocaleString("en-PH")}, down from ₱${from.toLocaleString("en-PH")}`, `/listing/${listingId}`]);
}
