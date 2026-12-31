import { prisma } from "@/lib/prisma";
import { CALLED_OUT_REASON } from "@/lib/callOuts";
import { easternDay } from "@/lib/incomeYear";
import { isParentOf } from "@/lib/parentLinks";
import { getBoolSetting } from "@/lib/siteSettings";
import { classOutcome, reportSummary, type ClassOutcome, type ReportMonth } from "@/lib/progressReport";

export interface ProgressReport {
  name: string;
  summary: string;
  classes: { id: string; at: Date; outcome: ClassOutcome }[];
  practice: { days: number; minutes: number };
  /** Scales finished this month, and the one open now. */
  finished: string[];
  current: string | null;
  songs: { id: string; title: string }[];
  songsTotal: number;
  /** The teacher's notes of the month that are not hidden from the student. Null when the viewer does not get them. */
  notes: { id: string; body: string; at: Date }[] | null;
}

/** Who is looking: the student, the studio, or a parent linked to this student. Anyone else may not see the report. */
export async function reportViewer(viewer: { id: string; role: string }, studentId: string): Promise<"self" | "studio" | "parent" | null> {
  if (viewer.id === studentId) return "self";
  if (viewer.role === "ADMIN") return "studio";
  return (await isParentOf(viewer.id, studentId)) ? "parent" : null;
}

/**
 * One student's month. Notes go to the student and the studio; a parent's copy has them only when the owner turned on
 * "Parents read your notes" (`parents.seeTeacherNotes`, off by default). Hidden notes never leave the studio.
 */
export async function getProgressReport(studentId: string, month: ReportMonth, viewer: "self" | "studio" | "parent", now = new Date()): Promise<ProgressReport | null> {
  const [y, m] = month.key.split("-").map(Number);
  // A day of slack on each side; rows are then placed by their Eastern day.
  const span = { gte: new Date(Date.UTC(y, m - 1, 1) - 86_400_000), lte: new Date(Date.UTC(y, m, 1) + 86_400_000) };
  const inMonth = (d: Date | null) => !!d && easternDay(d).startsWith(month.key);
  const [user, bookings, practice, scales, songs, songsTotal, notes] = await Promise.all([
    prisma.user.findUnique({ where: { id: studentId }, select: { name: true, email: true, role: true } }),
    prisma.classBooking.findMany({ where: { studentId, scheduledAt: span }, orderBy: { scheduledAt: "asc" }, select: { id: true, status: true, attendance: true, canceledReason: true, scheduledAt: true } }),
    prisma.fingerPracticeDay.findMany({ where: { userId: studentId, day: { startsWith: month.key } }, select: { seconds: true, completedAt: true } }),
    prisma.scaleProgress.findMany({ where: { userId: studentId, unlockedAt: { not: null } }, orderBy: { unlockedAt: "desc" }, select: { status: true, completedAt: true, scaleGroup: { select: { code: true, title: true } } } }),
    prisma.repertoireItem.findMany({ where: { studentId, learnedOn: span }, orderBy: { learnedOn: "asc" }, select: { id: true, title: true, learnedOn: true } }),
    prisma.repertoireItem.count({ where: { studentId } }),
    viewer === "parent" && !(await getBoolSetting("parents.seeTeacherNotes"))
      ? Promise.resolve(null)
      : prisma.studentNote.findMany({ where: { studentId, hiddenFromStudent: false, createdAt: span }, orderBy: { createdAt: "asc" }, select: { id: true, body: true, createdAt: true } }),
  ]);
  if (!user || user.role === "ADMIN") return null;

  const classes = bookings
    .filter((b) => inMonth(b.scheduledAt))
    .map((b) => ({ id: b.id, at: b.scheduledAt, outcome: classOutcome(b, now, CALLED_OUT_REASON) }))
    .filter((c): c is { id: string; at: Date; outcome: ClassOutcome } => c.outcome !== null);
  const count = (o: ClassOutcome) => classes.filter((c) => c.outcome === o).length;
  const practiceDays = practice.filter((p) => p.completedAt).length;
  const today = easternDay(now);
  const daysSoFar = today.startsWith(month.key) ? Number(today.slice(8, 10)) : month.days;
  const name = (s: { code: string; title: string }) => `${s.code}: ${s.title}`;
  const open = scales.find((s) => s.status !== "COMPLETED");

  return {
    name: user.name ?? user.email,
    summary: reportSummary({ came: count("Came"), absent: count("Absent"), calledOut: count("Called out"), practiceDays, daysSoFar }),
    classes,
    practice: { days: practiceDays, minutes: Math.round(practice.reduce((n, p) => n + p.seconds, 0) / 60) },
    finished: scales.filter((s) => s.status === "COMPLETED" && inMonth(s.completedAt)).map((s) => name(s.scaleGroup)).reverse(),
    current: open ? name(open.scaleGroup) : null,
    songs: songs.filter((s) => inMonth(s.learnedOn)).map((s) => ({ id: s.id, title: s.title })),
    songsTotal,
    notes: notes ? notes.filter((n) => inMonth(n.createdAt)).map((n) => ({ id: n.id, body: n.body, at: n.createdAt })) : null,
  };
}
