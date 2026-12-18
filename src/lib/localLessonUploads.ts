import { randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, open, readFile, stat, unlink } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { Readable } from "node:stream";
import { localLessonDirectory } from "@/lib/localLessonPdfs";
import { assertLessonContent } from "@/lib/storage";

// The Mac importer owns .local/lesson-pdfs. A deletion here must never touch the imported files.
export function localUploadDirectory() {
  const source = localLessonDirectory();
  if (!source) return null;
  // Only the opted-in test directory under this checkout is eligible. Resolve
  // its sibling at runtime, keeping private files out of Next's dependency graph.
  const original = resolve(source);
  const base = dirname(original);
  if (basename(original) !== "lesson-pdfs" || basename(base) !== ".local" || relative(process.cwd(), dirname(base))) return null;
  return join(base, "lesson-uploads");
}

const TYPES: Record<string, string> = {
  pdf: "application/pdf", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4v: "video/x-m4v",
};

function localMedia(ref: string) {
  const directory = localUploadDirectory();
  const match = /^local-media:([a-f0-9]{32})\.(pdf|mp4|mov|webm|m4v)$/.exec(ref);
  if (!match || !directory) return null;
  return { file: join(directory, match[1] + "." + match[2]), type: TYPES[match[2]] };
}

export class LocalUploadError extends Error {}

export function matchesLessonHeader(bytes: Buffer, type: string) {
  if (type === "application/pdf") return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  if (type === "video/webm") return bytes.subarray(0, 4).toString("hex") === "1a45dfa3";
  const atom = bytes.subarray(4, 8).toString("ascii");
  return (type === "video/quicktime" && ["moov", "mdat", "wide"].includes(atom)) ||
    (["video/mp4", "video/quicktime", "video/x-m4v"].includes(type) && atom === "ftyp");
}

export async function writeLocalMedia(body: ReadableStream<Uint8Array>, type: string, length: number) {
  const directory = localUploadDirectory();
  if (!directory) throw new LocalUploadError("Local uploads are off.");
  try {
    assertLessonContent(type, length);
  } catch {
    throw new LocalUploadError("Choose a PDF up to 100 MB or a video up to 3 GB.");
  }
  const extension = Object.keys(TYPES).find(ext => TYPES[ext] === type);
  if (!extension || !Number.isSafeInteger(length)) throw new LocalUploadError("Check the file type and size.");
  const name = randomBytes(16).toString("hex") + "." + extension;
  await mkdir(directory, { recursive: true });
  const file = join(directory, name);
  const handle = await open(file, "wx", 0o600);
  let complete = false;
  try {
    let header = Buffer.alloc(0);
    let total = 0;
    const reader = body.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > length) throw new LocalUploadError("The file is larger than expected.");
        if (header.length < 12) {
          header = Buffer.concat([header, value.subarray(0, 12 - header.length)]);
          if (header.length === 12 && !matchesLessonHeader(header, type)) throw new LocalUploadError("The file contents don’t match its type.");
        }
        await handle.writeFile(value);
      }
      if (total !== length || header.length < 12 || !matchesLessonHeader(header, type)) throw new LocalUploadError("The upload is incomplete.");
      complete = true;
    } finally {
      if (!complete) await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  } finally {
    await handle.close();
    if (!complete) await unlink(file).catch(() => undefined);
  }
  return "local-media:" + name;
}

export async function removeLocalMedia(ref: string) {
  const media = localMedia(ref);
  if (media) await unlink(media.file).catch(() => undefined);
}

export async function localMediaPdf(ref: string) {
  const media = localMedia(ref);
  if (!media || media.type !== "application/pdf") return null;
  return readFile(media.file).catch(() => null);
}

export function requestedBytes(range: string | null, size: number) {
  if (!range) return { start: 0, end: size - 1 };
  const found = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!found || (!found[1] && !found[2]) || size <= 0) return null;
  const start = found[1] ? Number(found[1]) : Math.max(0, size - Number(found[2]));
  const end = found[1] && found[2] ? Math.min(size - 1, Number(found[2])) : size - 1;
  if (start > end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
  return { start, end };
}

export async function localMediaVideo(ref: string, range: string | null, baseHeaders: Record<string,string>) {
  const media = localMedia(ref);
  const info = media && media.type.startsWith("video/") ? await stat(media.file).catch(() => null) : null;
  if (!media || !info?.isFile()) return new Response("File not found.", { status: 404, headers: baseHeaders });
  const bytes = requestedBytes(range, info.size);
  if (!bytes) return new Response(null, { status: 416, headers: { ...baseHeaders, "Content-Range": "bytes */" + info.size } });
  const { start, end } = bytes;
  const headers: Record<string,string> = {
    ...baseHeaders, "Content-Type": media.type, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes",
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${info.size}`;
  const video = Readable.toWeb(createReadStream(media.file, { start, end })) as ReadableStream<Uint8Array>;
  return new Response(video, { status: range ? 206 : 200, headers });
}
