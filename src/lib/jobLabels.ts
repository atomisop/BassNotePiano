/**
 * What each automatic task does, in plain words, for System > Automatic tasks and the alerts (T24). The code names
 * ("payment-plan-installments") stay the records' keys; people read these.
 */
export const JOB_LABELS: Record<string, string> = {
  "credit-expiry": "Expire old credits",
  "payment-plan-installments": "Send bills",
  "payment-plan-reservations": "Book weekly classes",
  "practice-reminders": "Practice reminders",
  "admin-daily-summary": "Morning email to you",
  "class-reminders": "Class reminders",
  "attendance-auto-charge": "Charge unmarked classes",
  "auto-approvals": "Approve payments from bank emails",
  "discord-class-channels": "Open Discord class calls",
  "mail-chain-probe": "Check studio email arrives",
  "db-backup": "Nightly backup",
  "slot-waitlist": "Tell the waitlist a time opened",
  "job-watchdog": "Watch the other tasks",
  "job-catch-up": "Catch up missed runs",
  "email-outbox-background": "Send queued emails",
  "keep-warm": "Keep the site awake",
};

/** The plain name of a task, or its code name for one added without a label. */
export function jobLabel(name: string): string {
  return JOB_LABELS[name] ?? name;
}
