import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SCALE_GROUPS } from "@/lib/curriculum";
import { prisma } from "./helpers";

// U11: a freshly migrated database had no Scale 7, because the curriculum migration only renamed an old scale-1 row.
const sql = readFileSync(path.join(process.cwd(), "prisma/migrations/20261211050000_add_missing_scale_7/migration.sql"), "utf8")
  .replace(/--[^\n]*\n/g, "")
  .trim()
  .replace(/;$/, "");
const scale7 = SCALE_GROUPS.find((s) => s.slug === "tizita-major")!;

class Rollback extends Error {}

describe("the Scale 7 migration", () => {
  it("leaves the migrated database with every scale the curriculum lists", async () => {
    const rows = await prisma.scaleGroup.findMany({ where: { slug: { in: SCALE_GROUPS.map((s) => s.slug) } }, select: { slug: true, order: true, code: true } });
    for (const s of SCALE_GROUPS) {
      expect(rows.find((r) => r.slug === s.slug), s.slug).toMatchObject({ order: s.order, code: s.code });
    }
  });

  it("adds nothing when Scale 7 is already there", async () => {
    expect(await prisma.$executeRawUnsafe(sql)).toBe(0);
  });

  it("adds Scale 7 with the curriculum's values when it is missing, once", async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.scaleGroup.deleteMany({ where: { slug: "tizita-major" } });
        expect(await tx.$executeRawUnsafe(sql)).toBe(1);
        expect(await tx.$executeRawUnsafe(sql)).toBe(0);
        const row = await tx.scaleGroup.findUniqueOrThrow({ where: { slug: "tizita-major" } });
        expect(row).toMatchObject({ order: scale7.order, code: scale7.code, title: scale7.title, kinitName: scale7.kinitName, formula: scale7.formula, roadmapId: "roadmap-scales" });
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  });

  it("never takes the place of another scale that holds order 6", async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        const old = await tx.scaleGroup.findUniqueOrThrow({ where: { slug: "tizita-major" } });
        await tx.scaleGroup.update({ where: { id: old.id }, data: { slug: "owner-renamed" } });
        expect(await tx.$executeRawUnsafe(sql)).toBe(0);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  });
});
