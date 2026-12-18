import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";
import { PDFDocument } from "pdf-lib";
import { localLessonDirectory, localPdfRef } from "../src/lib/localLessonPdfs";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const dir = localLessonDirectory();
  if (!dir) throw new Error("Set BNP_LOCAL_LESSON_DIR, a loopback NEXTAUTH_URL and a local database ending in _test.");

  // The original migration deliberately skips installations with no admin yet.
  // Reuse its exact sequence, titles and sizes without querying the live bucket.
  const sql = await readFile("prisma/migrations/20260923000000_add_scale_lesson_pdfs/migration.sql", "utf8");
  const rows = [...sql.matchAll(/\('([a-z-]+)', (\d+), '([^']+)', '[^']+', '([A-Za-z0-9-]+\.pdf)', (\d+)\)/g)];
  if (rows.length !== 13) throw new Error("Expected the 13 original curriculum PDFs. Check the lesson migration.");
  const files = await Promise.all(rows.map(async ([, slug, order, title, fileName, size]) => {
    const bytes = await readFile(join(dir, fileName));
    if (bytes.length !== Number(size) || !(await PDFDocument.load(bytes)).getPageCount()) {
      throw new Error(`Unexpected file size or empty document: ${fileName}`);
    }
    return { slug, order: Number(order), title, fileName, fileSizeBytes: BigInt(size), fileUrl: localPdfRef(bytes) };
  }));

  const db = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  try {
    const added = await db.$transaction(async (tx) => {
      const admin = await tx.user.findFirstOrThrow({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" } });
      const scales = await tx.scaleGroup.findMany({ select: { id: true, slug: true } });
      let count = 0;
      for (const { slug, ...file } of files) {
        const scaleGroupId = scales.find((scale) => scale.slug === slug)?.id;
        if (!scaleGroupId) throw new Error(`Missing scale ${slug}. Run npm run prisma:seed first.`);
        const existing = await tx.lesson.findUnique({
          where: { scaleGroupId_order: { scaleGroupId, order: file.order } },
        });
        if (existing) {
          if (existing.fileUrl === file.fileUrl && existing.fileName === file.fileName && existing.type === "PDF") continue;
          throw new Error(`A lesson already occupies ${slug} at position ${file.order}. No lessons were changed.`);
        }
        await tx.lesson.create({ data: { ...file, scaleGroupId, type: "PDF", uploadedById: admin.id } });
        count++;
      }
      return count;
    });
    console.log(`Verified ${files.length} local PDFs. Added ${added} lessons.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
