import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localUploadDirectory, requestedBytes, writeLocalMedia, removeLocalMedia, localMediaPdf, localMediaVideo } from "@/lib/localLessonUploads";

const pdf = Buffer.from("%PDF-1.7 12345678");
const mp4 = Buffer.from("0000ftypisom000012345678");
const media = (bytes: Uint8Array) => new ReadableStream<Uint8Array>({
  start(controller) {
    for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
    controller.close();
  },
});

describe("Private test library", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", "postgresql://127.0.0.1:55432/lessonfiles_test");
    vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
    vi.stubEnv("NETLIFY", undefined);
    vi.stubEnv("BNP_LOCAL_LESSON_DIR", ".local/lesson-pdfs");
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["BNP_LOCAL_LESSON_DIR", "public"],
    ["BNP_LOCAL_LESSON_DIR", ""],
    ["NEXTAUTH_URL", "https://example.org"],
    ["NETLIFY", "true"],
    ["DATABASE_URL", "postgresql://localhost/production"],
    ["DATABASE_URL", "postgresql://remote.example.org/lessonfiles_test"],
  ])("keeps writes off with %s=%s", async (key, value) => {
    vi.stubEnv(key, value);
    expect(localUploadDirectory()).toBeNull();
    await expect(writeLocalMedia(media(pdf), "application/pdf", pdf.length)).rejects.toThrow("off");
  });

  it("assigns an opaque name and reads exactly the original bytes for watermarking", async () => {
    const ref = await writeLocalMedia(media(pdf), "application/pdf", pdf.length);
    try {
      expect(ref).toMatch(/^local-media:[a-f0-9]{32}\.pdf$/);
      expect(await localMediaPdf(ref)).toEqual(pdf);
      expect(await localMediaPdf(ref + "/../note.pdf")).toBeNull();
      expect((await localMediaVideo(ref, null, {})).status).toBe(404);
    } finally {
      await removeLocalMedia(ref);
    }
    expect(await localMediaPdf(ref)).toBeNull();
  });

  it("serves seekable video without loading the full file for a byte range", async () => {
    const ref = await writeLocalMedia(media(mp4), "video/mp4", mp4.length);
    try {
      expect(await localMediaPdf(ref)).toBeNull();
      const result = await localMediaVideo(ref, "bytes=3-8", { "Cache-Control": "private, no-store" });
      expect(result.status).toBe(206);
      expect(result.headers.get("content-range")).toBe("bytes 3-8/" + mp4.length);
      expect(result.headers.get("cache-control")).toBe("private, no-store");
      expect(Buffer.from(await result.arrayBuffer())).toEqual(mp4.subarray(3,9));
      const invalid = await localMediaVideo(ref, "bytes=513-", {});
      expect(invalid.status).toBe(416);
      const full = await localMediaVideo(ref, null, {});
      expect(full.status).toBe(200);
      expect(Buffer.from(await full.arrayBuffer())).toEqual(mp4);
    } finally {
      await removeLocalMedia(ref);
    }
  });

  it("handles suffixes, open ends and requests that cannot be satisfied", () => {
    expect(requestedBytes("bytes=-5", 10)).toEqual({ start: 5, end: 9 });
    expect(requestedBytes("bytes=5-", 10)).toEqual({ start: 5, end: 9 });
    expect(requestedBytes("bytes=5-70", 10)).toEqual({ start: 5, end: 9 });
    for (const input of ["bytes=-", "bytes=-0", "bytes=15-20", "bytes=6-5", "bytes=0-1,3-4", "x"]) {
      expect(requestedBytes(input, 10)).toBeNull();
    }
  });

  it("rejects wrong media, invalid sizes and interrupted streams", async () => {
    await expect(writeLocalMedia(media(pdf), "text/html", pdf.length)).rejects.toThrow("Choose");
    await expect(writeLocalMedia(media(pdf), "video/mp4", pdf.length)).rejects.toThrow("contents");
    await expect(writeLocalMedia(media(pdf), "application/pdf", pdf.length + 10)).rejects.toThrow("incomplete");
    await expect(writeLocalMedia(media(pdf), "application/pdf", pdf.length - 1)).rejects.toThrow("larger");
    await expect(writeLocalMedia(media(pdf), "application/pdf", 101 * 1024 * 1024)).rejects.toThrow("100 MB");
  });
});
