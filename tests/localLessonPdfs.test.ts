import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localLessonDirectory, localPdfRef, readLocalLessonPdf } from "@/lib/localLessonPdfs";

const name = "Mode-1-Ionian.pdf";
const bytes = Buffer.from("local file fixture");
const ref = localPdfRef(bytes);

describe("private local lesson copies", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "bnp-lesson-"));
    vi.stubEnv("BNP_LOCAL_LESSON_DIR", dir);
    vi.stubEnv("DATABASE_URL", "postgresql://127.0.0.1:5432/lessons_test");
    vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
    vi.stubEnv("NETLIFY", undefined);
    await writeFile(join(dir, name), bytes);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  });

  it("only returns the exact imported file", async () => {
    expect(await readLocalLessonPdf(ref, name)).toEqual(bytes);
    expect(await readLocalLessonPdf(ref, "Missing.pdf")).toBeNull();
    expect(await readLocalLessonPdf(ref, "./" + name)).toBeNull();
    expect(await readLocalLessonPdf(ref, ".\\" + name)).toBeNull();
    expect(await readLocalLessonPdf("private:lessons/" + name, name)).toBeNull();
    await writeFile(join(dir, name), "different PDF");
    expect(await readLocalLessonPdf(ref, name)).toBeNull();
  });

  it.each([
    ["BNP_LOCAL_LESSON_DIR", ""],
    ["NETLIFY", "true"],
    ["NEXTAUTH_URL", "https://example.com"],
    ["DATABASE_URL", "postgresql://example.com/lessons_test"],
    ["DATABASE_URL", "postgresql://localhost/lessons"],
    ["DATABASE_URL", "postgresql://localhost/lessons_test?host=example.com"],
    ["DATABASE_URL", "invalid"],
  ])("disables reads and imports for %s=%s", async (key, value) => {
    vi.stubEnv(key, value);
    expect(localLessonDirectory()).toBeNull();
    expect(await readLocalLessonPdf(ref, name)).toBeNull();
  });
});
