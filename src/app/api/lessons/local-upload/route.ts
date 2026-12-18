import { revalidatePath } from "next/cache";
import { getServerAuthSession } from "@/lib/auth";
import { createLesson } from "@/lib/courseContent";
import { localUploadDirectory, LocalUploadError, writeLocalMedia, removeLocalMedia } from "@/lib/localLessonUploads";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function isPreview(request: Request) {
  if (!localUploadDirectory()) return false;
  try {
    const origin = new URL(request.headers.get("origin") || "");
    const host = new URL(process.env.NEXTAUTH_URL ?? "");
    return ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
      && host.protocol === origin.protocol && host.port === origin.port
      && request.headers.get("host") === origin.host;
  } catch {
    return false;
  }
}

// A single local request writes the file and creates the lesson. There are no public URLs
// or filesystem paths in the response. Live uploads continue to use the object store.
export async function PUT(request: Request) {
  if (!isPreview(request)) return new Response(null, { status: 404 });
  const session = await getServerAuthSession();
  if (!session?.user || session.user.role !== "ADMIN") return new Response(null, { status: 403 });
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true } });
  if (user?.role !== "ADMIN") return new Response(null, { status: 403 });
  const contentType = request.headers.get("content-type") ?? "";
  const length = Number(request.headers.get("content-length"));
  if (!request.body || !Number.isSafeInteger(length) || length <= 0) return new Response("Choose a file.", { status: 400 });
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(decodeURIComponent(request.headers.get("x-lesson-details") ?? ""));
  } catch {
    return new Response("Check the lesson details.", { status: 400 });
  }
  const text = (key: string) => typeof data?.[key] === "string" ? data[key].trim() : "";
  const slug = text("scaleGroupSlug");
  const title = text("title");
  const description = text("description");
  const fileName = text("fileName");
  if (!slug || slug.length > 160 || !title || title.length > 120 || description.length > 1000
    || !fileName || fileName.length > 255 || /[\\/\r\n]/.test(fileName)) {
    return new Response("Choose a scale and a short title.", { status: 400 });
  }
  if (!await prisma.scaleGroup.findUnique({ where: { slug }, select: { id: true } })) {
    return new Response("Choose an existing scale.", { status: 404 });
  }
  const type = contentType === "application/pdf" ? "PDF" : "VIDEO";
  const seconds = type === "VIDEO" && typeof data.durationSeconds === "number" && Number.isInteger(data.durationSeconds)
    && data.durationSeconds > 0 && data.durationSeconds < 86400 ? data.durationSeconds : undefined;
  let ref: string | null = null;
  try {
    ref = await writeLocalMedia(request.body, contentType, length);
    await createLesson({
      scaleGroupSlug: slug, title, description, type, fileUrl: ref, fileName,
      durationSeconds: seconds, fileSizeBytes: length, uploadedById: session.user.id,
    });
  } catch (err) {
    if (ref) await removeLocalMedia(ref);
    if (err instanceof LocalUploadError) return new Response(err.message, { status: 400 });
    return new Response("Couldn’t save this lesson. Try again.", { status: 500 });
  }
  revalidatePath("/admin/lessons");
  revalidatePath("/scales/" + slug);
  return new Response(null, { status: 201, headers: { "Cache-Control": "no-store" } });
}
