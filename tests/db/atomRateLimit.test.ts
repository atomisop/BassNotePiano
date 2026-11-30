import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, getServerSession: async () => null, authOptions: {} }));
import { assertAssistantRateLimit, assertSuggestionRateLimit } from "@/lib/assistant";
import { newTag, prisma } from "./helpers";

const tag = newTag("arl");
// A test-only IPv4-looking key per run, so rows from other runs never count.
const addr = (n: number) => `${tag}-198.51.100.${n}`;

afterAll(async () => {
  await prisma.assistantRateLimit.deleteMany({ where: { OR: [{ identifier: { contains: tag } }, { identifier: { in: ["anon:all", "suggest:anon:all"] }, createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) } }] } });
});

const settle = (calls: Promise<void>[]) => Promise.allSettled(calls).then((all) => all.filter((r) => r.status === "fulfilled").length);

describe("Atom's rate limits", () => {
  it("let at most the window's max through when one address sends a burst in parallel", async () => {
    const passed = await settle(Array.from({ length: 20 }, () => assertAssistantRateLimit(addr(1), false)));
    expect(passed).toBeLessThanOrEqual(3);
    // Refused tries take their own rows back out: only the ones that passed are counted.
    expect(await prisma.assistantRateLimit.count({ where: { identifier: addr(1) } })).toBe(passed);
  });

  it("let one visitor ask up to the minute's max one after another, then refuse", async () => {
    for (let i = 0; i < 3; i++) await expect(assertAssistantRateLimit(addr(3), false)).resolves.toBeUndefined();
    await expect(assertAssistantRateLimit(addr(3), false)).rejects.toThrow(/lot of questions/);
    expect(await prisma.assistantRateLimit.count({ where: { identifier: addr(3) } })).toBe(3);
  });

  it("hold suggestions to their own limit under a burst too", async () => {
    const passed = await settle(Array.from({ length: 40 }, () => assertSuggestionRateLimit(addr(2), false)));
    expect(passed).toBeLessThanOrEqual(16);
  });

  it("count every anonymous visitor together against one ceiling", async () => {
    expect(await prisma.assistantRateLimit.count({ where: { identifier: "anon:all", createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } })).toBeGreaterThanOrEqual(1);
  });
});
