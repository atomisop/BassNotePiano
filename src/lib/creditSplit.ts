import { formatCredits, storedToCredits } from "@/lib/classCreditPricing";

/**
 * A balance as the booking rules see it: the credits booked classes already hold are not free to book with. The top bar, Lessons and
 * the admin screens all show the same two numbers from here, so "credits" never means the total in one place and the free part in another.
 * Both inputs are STORED amounts (half-classes); the answer is in credits.
 */
export function splitCredits(totalStored: number, heldStored: number): { free: number; booked: number } {
  const held = Math.max(0, heldStored);
  return { free: storedToCredits(Math.max(0, totalStored - held)), booked: storedToCredits(held) };
}

/** "2 free · 1 booked", or "2 free" when nothing is booked. */
export function creditSplitLabel(totalStored: number, heldStored: number): string {
  const { free, booked } = splitCredits(totalStored, heldStored);
  return booked > 0 ? `${formatCredits(free)} free · ${formatCredits(booked)} booked` : `${formatCredits(free)} free`;
}
