/**
 * The one way the admin names an overdue plan bill (T7): "Overdue since Dec 3 · $179.99", in red, wherever it shows (the People side
 * panel, the student page, the support panel). Pure, so the browser and the server share it.
 */
export interface OverdueBill {
  /** When the bill was due (ISO, so it crosses to the browser). */
  since: string;
  amountCents: number;
  /** The open bill to mark paid, when there is one waiting for the transfer (a group's combined bill when it is held in one). */
  markableBillId: string | null;
  /** The bill was sent in and waits for approval: Approve it, not Mark paid. */
  sentIn: boolean;
  /** Someone else pays it (a group payer or a parent): the reminder goes to them. */
  payerName: string | null;
}

const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export function overdueLabel(bill: Pick<OverdueBill, "since" | "amountCents">): string {
  const day = new Date(bill.since).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
  return `Overdue since ${day} · ${money(bill.amountCents)}`;
}
