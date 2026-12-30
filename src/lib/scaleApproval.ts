import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { unlockScaleForUser } from "@/lib/access";
import { getCurriculumEntitlement } from "@/lib/entitlement";
import { getNumberSetting } from "@/lib/siteSettings";
import { computeNextApproval, isFullAccess, type ApprovalScaleState, type NextApproval } from "@/lib/entitlementRules";
import { createNotification } from "@/lib/notifications";
import { hiddenRoadmapIds } from "@/lib/roadmaps";

export class ScaleApprovalError extends Error {}

/** The student's scale-by-scale state in the shape computeNextApproval reads. */
export async function loadApprovalStates(userId: string): Promise<ApprovalScaleState[]> {
  const [allScaleGroups, rows, hidden] = await Promise.all([
    prisma.scaleGroup.findMany({ orderBy: { order: "asc" }, select: { id: true, slug: true, order: true, roadmapId: true } }),
    prisma.scaleProgress.findMany({ where: { userId }, select: { scaleGroupId: true, status: true, unlockedAt: true } }),
    hiddenRoadmapIds(),
  ]);
  // A hidden roadmap's scales are never the next one to approve.
  const scaleGroups = allScaleGroups.filter((sg) => !sg.roadmapId || !hidden.has(sg.roadmapId));
  const byGroup = new Map(rows.map((r) => [r.scaleGroupId, r]));
  return scaleGroups.map((sg) => {
    const row = byGroup.get(sg.id);
    return {
      slug: sg.slug,
      order: sg.order,
      status: row?.status ?? "LOCKED",
      unlockedAt: row?.unlockedAt ? row.unlockedAt.getTime() : null,
    };
  });
}

export async function getNextApproval(userId: string): Promise<NextApproval> {
  return computeNextApproval(await loadApprovalStates(userId), Date.now(), await getNumberSetting("access.scaleUnlockIntervalDays"));
}

/**
 * The teacher's "release the next scale" action. Always releases the
 * student's actual next scale, never an arbitrary one, so an approval can't
 * skip ahead by accident. `force` lets the teacher go past the two automatic
 * rules (previous scale's checklist, one scale per week) for a fast learner,
 * but never past the payment requirement.
 */
export async function approveNextScale(userId: string, opts: { force?: boolean } = {}) {
  const entitlement = await getCurriculumEntitlement(userId);
  if (!isFullAccess(entitlement.kind) || entitlement.kind === "ADMIN") {
    throw new ScaleApprovalError("This student doesn't have an active plan, so there's nothing to release yet.");
  }

  const next = await getNextApproval(userId);
  if (next.state === "ALL_UNLOCKED") throw new ScaleApprovalError("Every scale is already unlocked for this student.");
  if (!opts.force) {
    if (next.state === "NEEDS_CHECKLIST") {
      throw new ScaleApprovalError("They haven't finished the previous scale's lessons, practice, and quiz yet.");
    }
    if (next.state === "WAITING_PACE") {
      throw new ScaleApprovalError(`One new scale per week: this one can be released on ${new Date(next.availableAt).toLocaleDateString("en-US")}.`);
    }
  }

  await unlockScaleForUser(userId, next.nextSlug);
  await sendScaleUnlockedNotice(userId, next.nextSlug);

  return next.nextSlug;
}

/** "A new scale is unlocked": the one notice for a scale opened by the teacher, whether by approval or the student page's Unlock. */
export async function sendScaleUnlockedNotice(userId: string, slug: string): Promise<void> {
  const scale = await prisma.scaleGroup.findUnique({ where: { slug }, select: { code: true, title: true } });
  await createNotification({
    userId,
    type: "CURRICULUM_ACCESS_GRANTED",
    title: "A new scale is unlocked",
    body: scale ? `${scale.code}: ${scale.title} is ready for you.` : "Your next scale is ready for you.",
    emailCategory: "roleUpdates",
  }).catch((err) => console.error(`Failed to notify user ${userId} of a scale unlock (non-blocking):`, err));
}

/**
 * "Open the next scale by itself" (owner setting `scales.autoApprove`, off by default; run by the daily job). Every student who is
 * READY by the ordinary rules (checklist complete, a week since the last unlock, an active plan) gets their next scale exactly as if
 * the teacher had tapped Approve: the same function, the same notice, nothing forced. Returns how many were opened.
 */
export async function autoApproveReadyScales(): Promise<number> {
  const { getBoolSetting } = await import("@/lib/siteSettings");
  if (!(await getBoolSetting("scales.autoApprove"))) return 0;
  const { getAdminProgressOverview } = await import("@/lib/admin");
  const progress = await getAdminProgressOverview("", { all: true });
  const ready = progress.filter((p) => p.hasCurriculumAccess && p.accessKind !== "ADMIN" && p.nextApproval.state === "READY");
  let opened = 0;
  for (const student of ready) {
    try {
      await approveNextScale(student.id, { force: false });
      opened++;
    } catch (err) {
      if (!(err instanceof ScaleApprovalError)) console.error("Opening a ready scale failed (non-blocking):", err);
    }
  }
  if (opened > 0) await logAudit({ actorId: null, action: "scale.release", targetType: "Setting", targetId: "scales.autoApprove", detail: `Opened the next scale for ${opened} student(s) by the automatic setting` }).catch(() => undefined);
  return opened;
}
