import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (Macintosh) Safari/605" }), cookies: async () => ({ get: () => undefined }) }));
import { authOptions } from "@/lib/auth";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("gsid");
const ids: string[] = [];

afterAll(async () => {
  await prisma.knownDevice.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

describe("a Google sign-in's session", () => {
  it("gets its own session id in the token, recorded on the device, so 'Sign out this device' can end exactly it", async () => {
    const u = await makeUser(tag, "Google Person", { emailVerified: new Date() });
    ids.push(u.id);
    const jwt = authOptions.callbacks!.jwt!;
    // NextAuth hands the jwt callback the adapter's user row (no sid on it) and the Google account.
    const token = await jwt({ token: { sub: u.id }, user: { id: u.id, email: u.email, name: u.name } as never, account: { provider: "google", type: "oauth", providerAccountId: "g-1" } as never, trigger: "signIn" } as never);
    expect(typeof token.sid).toBe("string");
    const device = await prisma.knownDevice.findFirst({ where: { userId: u.id } });
    expect(device?.sessionIds ?? []).toContain(token.sid);
  });

  it("leaves a credentials sign-in's own id alone", async () => {
    const u = await makeUser(tag, "Code Person", { emailVerified: new Date() });
    ids.push(u.id);
    const jwt = authOptions.callbacks!.jwt!;
    const token = await jwt({ token: { sub: u.id }, user: { id: u.id, email: u.email, name: u.name, sid: "from-authorize" } as never, account: { provider: "credentials", type: "credentials", providerAccountId: u.id } as never, trigger: "signIn" } as never);
    expect(token.sid).toBe("from-authorize");
  });
});
