import { describe, expect, it } from "vitest";
import { cookieFromHeader, encodeEntry, encodeKidLock, MAX_REMEMBERED, readEntries, readKidLock, REMEMBER_DAYS, withEntry, withoutEntry, writeEntries } from "@/lib/accountSwitchRules";

const SECRET = "test-secret";
const DEVICE = "devicedevicedevicedevice1";
const OTHER_DEVICE = "otherdeviceotherdevice22";
const now = 1_800_000_000;
const id = (n: number) => `cmuser${String(n).padStart(8, "0")}abc`;
const sid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const entry = (n: number, issuedAt = now, sessionVersion = 0) => ({ userId: id(n), issuedAt, sessionVersion, sid: sid(n) });

describe("remembered accounts cookie", () => {
  it("reads back what it wrote, newest first", () => {
    const entries = withEntry(withEntry([], entry(1, now - 100)), entry(2, now, 3));
    expect(readEntries(writeEntries(entries, SECRET, DEVICE), SECRET, DEVICE, now)).toEqual([entry(2, now, 3), entry(1, now - 100)]);
  });

  it("only reads in the browser it was written for", () => {
    const value = writeEntries([entry(1)], SECRET, DEVICE);
    expect(readEntries(value, SECRET, OTHER_DEVICE, now)).toEqual([]);
    expect(readEntries(value, SECRET, null, now)).toEqual([]);
  });

  it("drops a forged, altered or foreign-secret entry", () => {
    const good = encodeEntry(entry(1, now, 1), SECRET, DEVICE);
    const [u, t, , s, sig] = good.split(".");
    expect(readEntries(`${u}.${t}.2.${s}.${sig}`, SECRET, DEVICE, now)).toEqual([]); // version bumped by hand
    expect(readEntries(`${id(9)}.${t}.1.${s}.${sig}`, SECRET, DEVICE, now)).toEqual([]); // someone else's id
    expect(readEntries(`${u}.${t}.1.${sid(7)}.${sig}`, SECRET, DEVICE, now)).toEqual([]); // another session
    expect(readEntries(good, "other-secret", DEVICE, now)).toEqual([]);
    expect(readEntries(`${good}~garbage~a.b.c.d.e`, SECRET, DEVICE, now)).toHaveLength(1);
    expect(readEntries("", SECRET, DEVICE, now)).toEqual([]);
    expect(readEntries(good, "", DEVICE, now)).toEqual([]);
  });

  it("forgets entries older than the remember window, and ones from the future", () => {
    const old = encodeEntry(entry(1, now - REMEMBER_DAYS * 86_400 - 1), SECRET, DEVICE);
    const future = encodeEntry(entry(2, now + 3600), SECRET, DEVICE);
    expect(readEntries(`${old}~${future}`, SECRET, DEVICE, now)).toEqual([]);
  });

  it("keeps one entry per account and at most a few accounts", () => {
    let list = withEntry([], entry(1, now - 10));
    list = withEntry(list, entry(1, now, 1));
    expect(list).toEqual([entry(1, now, 1)]);
    for (let n = 2; n <= MAX_REMEMBERED + 3; n++) list = withEntry(list, entry(n));
    expect(list).toHaveLength(MAX_REMEMBERED);
    expect(withoutEntry(list, list[0].userId)).toHaveLength(MAX_REMEMBERED - 1);
  });

  it("reads one cookie from a header", () => {
    expect(cookieFromHeader("a=1; bnp-accounts=x%7Ey; b=2", "bnp-accounts")).toBe("x~y");
    expect(cookieFromHeader("a=1", "bnp-accounts")).toBeNull();
    expect(cookieFromHeader(null, "bnp-accounts")).toBeNull();
  });
});

describe("kid lock", () => {
  it("names the parent who set it, for this browser only", () => {
    const lock = encodeKidLock(id(1), now, SECRET, DEVICE);
    expect(readKidLock(lock, SECRET, DEVICE, now)).toEqual({ locked: true, parentId: id(1) });
    expect(readKidLock(null, SECRET, DEVICE, now)).toEqual({ locked: false });
  });

  it("stays locked, naming nobody, when tampered with or read in another browser", () => {
    const lock = encodeKidLock(id(1), now, SECRET, DEVICE);
    expect(readKidLock(lock, SECRET, OTHER_DEVICE, now)).toEqual({ locked: true, parentId: null });
    expect(readKidLock(lock.replace(id(1), id(2)), SECRET, DEVICE, now)).toEqual({ locked: true, parentId: null });
    expect(readKidLock("junk", SECRET, DEVICE, now)).toEqual({ locked: true, parentId: null });
  });
});
