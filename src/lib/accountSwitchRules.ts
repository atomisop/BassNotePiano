import { createHmac, timingSafeEqual } from "crypto";

/**
 * Switching accounts on one device, Google style (src/lib/accountSwitch.ts does the database side). Every account that signs in on a
 * device is remembered in one httpOnly cookie as a signed entry: its id, when it was remembered, its session version and the id of the
 * session that remembered it. The signature also covers this browser's own random id (DEVICE_COOKIE), so an entry copied into another
 * browser does not read. A tap in the profile menu signs in as a remembered account without its password, but only while its entry is
 * genuine, recent (REMEMBER_DAYS), its session version still matches (a password change or "sign out other devices" ends it) and the
 * session it came from was not signed out ("sign out this device" ends it).
 *
 * The kid lock (KID_LOCK_COOKIE): opening a kid's profile locks switching in this browser to everyone, until the parent who opened it
 * signs in again with their own password or an emailed code (not Google, which may already be signed in on a shared device). So a kid handed the device cannot reach a grown-up's account by switching, even
 * after signing in to some other account. Nothing here talks to the database.
 */

export const ACCOUNTS_COOKIE = "bnp-accounts";
export const DEVICE_COOKIE = "bnp-device";
export const KID_LOCK_COOKIE = "bnp-kid-lock";
export const REMEMBER_DAYS = 30;
export const MAX_REMEMBERED = 5;

export interface RememberedEntry {
  userId: string;
  /** Seconds since 1970, when this device remembered the account. */
  issuedAt: number;
  sessionVersion: number;
  /** The session (`sid`) that remembered it: signing that session out ends the entry. */
  sid: string;
}

const ID = /^[a-z0-9]{10,40}$/;
const SID = /^[0-9a-f-]{36}$/;
const DEVICE = /^[A-Za-z0-9_-]{20,64}$/;

export function isDeviceId(value: string | null | undefined): value is string {
  return typeof value === "string" && DEVICE.test(value);
}

function keyFrom(secret: string): Buffer {
  return createHmac("sha256", "bnp-account-switch").update(secret).digest();
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", keyFrom(secret)).update(payload).digest("base64url");
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const payloadOf = (e: RememberedEntry, deviceId: string) => `${e.userId}.${e.issuedAt}.${e.sessionVersion}.${e.sid}|${deviceId}`;

export function encodeEntry(e: RememberedEntry, secret: string, deviceId: string): string {
  return `${e.userId}.${e.issuedAt}.${e.sessionVersion}.${e.sid}.${sign(payloadOf(e, deviceId), secret)}`;
}

/** The genuine, unexpired entries in a cookie value for this browser, newest first, one per account. Anything else is dropped. */
export function readEntries(value: string | null | undefined, secret: string, deviceId: string | null | undefined, nowSec: number): RememberedEntry[] {
  if (!value || !secret || !isDeviceId(deviceId)) return [];
  const out: RememberedEntry[] = [];
  for (const part of value.split("~").slice(0, MAX_REMEMBERED * 2)) {
    const [userId, issued, version, sid, sig] = part.split(".");
    if (!userId || !ID.test(userId) || !/^\d{1,12}$/.test(issued ?? "") || !/^\d{1,9}$/.test(version ?? "") || !SID.test(sid ?? "") || !sig) continue;
    const entry = { userId, issuedAt: Number(issued), sessionVersion: Number(version), sid };
    if (entry.issuedAt > nowSec + 60 || nowSec - entry.issuedAt > REMEMBER_DAYS * 86_400) continue;
    if (!same(sign(payloadOf(entry, deviceId), secret), sig)) continue;
    if (!out.some((e) => e.userId === userId)) out.push(entry);
  }
  return out.sort((a, b) => b.issuedAt - a.issuedAt);
}

export function writeEntries(entries: RememberedEntry[], secret: string, deviceId: string): string {
  return entries.slice(0, MAX_REMEMBERED).map((e) => encodeEntry(e, secret, deviceId)).join("~");
}

/** This account remembered now (first in the list), replacing any older entry for it; the oldest falls off past MAX_REMEMBERED. */
export function withEntry(entries: RememberedEntry[], entry: RememberedEntry): RememberedEntry[] {
  return [entry, ...entries.filter((e) => e.userId !== entry.userId)].slice(0, MAX_REMEMBERED);
}

export function withoutEntry(entries: RememberedEntry[], userId: string): RememberedEntry[] {
  return entries.filter((e) => e.userId !== userId);
}

/** The kid lock: which parent opened a kid's profile in this browser, signed for this browser. */
export function encodeKidLock(parentId: string, issuedAt: number, secret: string, deviceId: string): string {
  return `${parentId}.${issuedAt}.${sign(`lock|${parentId}.${issuedAt}|${deviceId}`, secret)}`;
}

/**
 * Whether switching is locked in this browser, and for which parent. A cookie that is present but does not read (tampered, another
 * browser's, too old) still counts as locked: only the parent's own sign-in clears it.
 */
export function readKidLock(value: string | null | undefined, secret: string, deviceId: string | null | undefined, nowSec: number): { locked: false } | { locked: true; parentId: string | null } {
  if (!value) return { locked: false };
  const [parentId, issued, sig] = value.split(".");
  if (!parentId || !ID.test(parentId) || !/^\d{1,12}$/.test(issued ?? "") || !sig || !isDeviceId(deviceId)) return { locked: true, parentId: null };
  if (nowSec - Number(issued) > REMEMBER_DAYS * 86_400) return { locked: true, parentId: null };
  return same(sign(`lock|${parentId}.${issued}|${deviceId}`, secret), sig) ? { locked: true, parentId } : { locked: true, parentId: null };
}

/** Reads one cookie out of a raw Cookie header. */
export function cookieFromHeader(header: string | null | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export type SwitchRefusal = "not-remembered" | "admin" | "closed" | "from-kid-profile" | "not-your-child" | "child-account";

/** Why a switch to an account is refused, in plain words for the menu. */
export function switchRefusalMessage(reason: SwitchRefusal): string {
  switch (reason) {
    case "admin":
      return "An admin account always signs in with its password.";
    case "from-kid-profile":
      return "A kid's profile was opened here. The parent signs in with their password first.";
    case "child-account":
      return "A child account cannot switch to other accounts.";
    case "not-your-child":
      return "That profile is not one of your kids.";
    case "closed":
      return "That account cannot be used right now.";
    default:
      return "Sign in to that account again on this device.";
  }
}
