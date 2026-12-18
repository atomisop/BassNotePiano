import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Local copies use a content hash, never a public URL. Both the importer and
// the signed-in file route must opt in on a local test database.
export function localLessonDirectory(): string | null {
  const directory = process.env.BNP_LOCAL_LESSON_DIR;
  if (!directory || process.env.NETLIFY) return null;
  try {
    const db = new URL(process.env.DATABASE_URL ?? "");
    const site = new URL(process.env.NEXTAUTH_URL ?? "");
    const loopback = ["127.0.0.1", "localhost", "[::1]"];
    if (!loopback.includes(db.hostname) || !loopback.includes(site.hostname)) return null;
    if (!["postgresql:", "postgres:"].includes(db.protocol) || !/^\/[a-z0-9_]+_test$/.test(db.pathname)) return null;
    if (db.searchParams.has("host")) return null;
    return directory;
  } catch {
    return null;
  }
}

export function localPdfRef(bytes: Uint8Array): string {
  return "local-pdf:" + createHash("sha256").update(bytes).digest("hex");
}

export async function readLocalLessonPdf(fileUrl: string, fileName: string) {
  const directory = localLessonDirectory();
  if (!directory || !/^[A-Za-z0-9-]+\.pdf$/.test(fileName) || !/^local-pdf:[a-f0-9]{64}$/.test(fileUrl)) return null;
  const bytes = await readFile(join(directory, fileName)).catch(() => null);
  return bytes && localPdfRef(bytes) === fileUrl ? bytes : null;
}
