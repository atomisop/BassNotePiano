import { cache } from "react";
import { getAttentionItems, type AttentionItem } from "@/lib/admin";
import { getFollowUpPeople } from "@/lib/adminFollowUps";
import { buildNeedsYou, type NeedsYouRow } from "@/lib/needsYou";

/**
 * Needs you, read once: the Overview, the alerts button and the attendance shortcut all show these rows, so their counts can never
 * disagree (T4, T28). The rows are the same for every admin, so a server keeps them for a short while: the alerts button is drawn on
 * every admin page and refreshed every few minutes, and the work behind it (ready scales, stopped tasks) is not free.
 */
const KEEP_MS = 20_000;
let kept: { at: number; rows: Promise<NeedsYouRow[]> } | null = null;

async function readNeedsYouRows(): Promise<NeedsYouRow[]> {
  const [attention, overdue] = await Promise.all([getAttentionItems().catch(() => [] as AttentionItem[]), getFollowUpPeople("overdue").catch(() => [])]);
  return buildNeedsYou(attention, [{ key: "overdue", total: overdue.length, href: "/admin/payment-plans?status=OVERDUE" }]);
}

export const getNeedsYouRows = cache(async (fresh = false): Promise<NeedsYouRow[]> => {
  const now = Date.now();
  if (fresh || !kept || now - kept.at > KEEP_MS) {
    const rows = readNeedsYouRows();
    kept = { at: now, rows };
    rows.catch(() => {
      if (kept?.rows === rows) kept = null;
    });
  }
  return kept.rows;
});
