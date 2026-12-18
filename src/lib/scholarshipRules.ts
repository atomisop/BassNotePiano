import { randomInt } from "node:crypto";
import { SCHOLARSHIP_CODE_LENGTH } from "@/lib/scholarshipCode";

export { SCHOLARSHIP_CODE_LENGTH, normalizeScholarshipCode, formatScholarshipCode } from "@/lib/scholarshipCode";
/** A scholarship takes 1 to this percent off the 6 Month plan; 100 makes it free. */
export { MAX_SCHOLARSHIP_PERCENT } from "@/lib/classCreditPricing";

/** A random 16 digit code. Uses the system's secure random source, never Math.random. */
export function makeScholarshipCode(): string {
  let out = "";
  for (let i = 0; i < SCHOLARSHIP_CODE_LENGTH; i++) out += String(randomInt(0, 10));
  return out;
}

export type ScholarshipStatus = "available" | "claimed" | "ended" | "expired" | "revoked";

export function scholarshipStatus(row: { claimedAt: Date | null; revokedAt: Date | null; expiresAt: Date | null }, now: Date = new Date()): ScholarshipStatus {
  if (row.claimedAt) return row.revokedAt ? "ended" : "claimed";
  if (row.revokedAt) return "revoked";
  if (row.expiresAt && row.expiresAt <= now) return "expired";
  return "available";
}
