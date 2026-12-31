import { prisma } from "@/lib/prisma";
import { OWNER_EMAIL } from "@/lib/adminNotifications";
import { getFollowUpPeople } from "@/lib/adminFollowUps";
import { sendAdminMessage } from "@/lib/mail";
import { messageTemplates } from "@/lib/messageTemplates";
import { getBoolSetting } from "@/lib/siteSettings";
import { claimNoticeMarker } from "@/lib/studentNotices";

const DAY = 86_400_000;
/** One run never writes to more people than this, so a first run on an old studio cannot message everyone at once. */
const PER_RUN = 20;

/**
 * Two messages the studio can have sent by itself (2026-12-31), both OFF unless the owner turns them on in Settings > Reminders:
 * a welcome when a student's first plan payment is approved, and one "we miss you" to a student who went quiet. Each uses the
 * teacher's own template, goes once per person (a marker row), in the app and by email like any message from the studio, and is
 * sent in the owner's name. Run by the daily job.
 */
export async function sendAutoMessages(now = new Date()): Promise<{ welcomed: number; missed: number }> {
  const [welcomeOn, missOn] = await Promise.all([getBoolSetting("messages.autoWelcome"), getBoolSetting("messages.autoMissYou")]);
  if (!welcomeOn && !missOn) return { welcomed: 0, missed: 0 };
  const owner = await prisma.user.findFirst({ where: { role: "ADMIN", email: { equals: OWNER_EMAIL, mode: "insensitive" } }, select: { id: true } });
  if (!owner) return { welcomed: 0, missed: 0 };

  const send = async (userId: string, name: string | null, templateId: string, marker: string): Promise<boolean> => {
    if (!(await claimNoticeMarker(marker))) return false;
    const t = messageTemplates((name ?? "").split(" ")[0]).find((x) => x.id === templateId)!;
    await sendAdminMessage(owner.id, userId, t.title, t.body, { sendEmail: true, supportCta: false });
    return true;
  };

  let welcomed = 0;
  if (welcomeOn) {
    // A first plan bill approved in the last three days, so a missed run still catches it and an old student is never welcomed late.
    const firsts = await prisma.zellePayment.findMany({
      where: { purpose: "PAYMENT_PLAN_INSTALLMENT", installmentNumber: 1, status: "VERIFIED", reviewedAt: { gte: new Date(now.getTime() - 3 * DAY) }, user: { role: "STUDENT", bannedAt: null } },
      select: { user: { select: { id: true, name: true } } },
      take: PER_RUN * 3,
    });
    for (const p of firsts) {
      if (welcomed >= PER_RUN) break;
      if (await send(p.user.id, p.user.name, "welcome", `auto-welcome:${p.user.id}`).catch(() => false)) welcomed++;
    }
  }

  let missed = 0;
  if (missOn) {
    const quiet = await getFollowUpPeople("quiet", now);
    for (const p of quiet) {
      if (missed >= PER_RUN) break;
      if (await send(p.id, p.name, "miss", `auto-miss-you:${p.id}`).catch(() => false)) missed++;
    }
  }
  return { welcomed, missed };
}
