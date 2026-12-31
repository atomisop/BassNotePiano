import { teacherProfile } from "./teacherProfile";
import type { SettingCategory, SettingDef, SettingValue } from "./siteSettingsDefs";

interface Section {
  title: string;
  keys: string[];
  folded?: boolean;
  pair?: boolean;
}

// Order follows a teacher's workflow. Defaults, limits and types stay in siteSettingsDefs.
export const SETTING_NAV: { name: string; areas: SettingCategory[] }[] = [
  { name: "Classes", areas: ["booking", "cancellation", "discord"] },
  { name: "Students", areas: ["signup", "trial", "phone"] },
  { name: "Studio", areas: ["teacher", "payments", "reminders", "atom", "security"] },
];

export const SETTING_SECTIONS: Record<SettingCategory, Section[]> = {
  booking: [
    { title: "New bookings", keys: ["booking.paused", "booking.requestMode", "booking.allowFamily"] },
    { title: "Booking window", keys: ["booking.minNoticeHours", "booking.horizonWeeks", "booking.allowSameDay", "booking.maxClassesPerDay"], pair: true },
    { title: "Booking alerts", keys: ["booking.emailOwnerOnRequest", "booking.notifyAdminOnBooking"], folded: true },
    { title: "Pause message & booking limit", keys: ["booking.pausedMessage", "booking.perHourLimit"], folded: true },
  ],
  cancellation: [
    { title: "Student permissions", keys: ["cancel.studentCanCancel", "cancel.studentCanReschedule", "cancel.cutoffHours"] },
  ],
  discord: [
    { title: "Class calls", keys: ["discord.enabled", "discord.addOwner", "discord.autoMove"] },
    { title: "Call times", keys: ["discord.openBeforeMinutes", "discord.closeAfterMinutes", "discord.testChannelMinutes"], pair: true },
    { title: "Join links", keys: ["discord.notifyOwner", "discord.notifyStudents"] },
    { title: "Connection reminders", keys: ["discord.promptEnabled", "discord.promptSeconds", "discord.promptRepeatMinutes"], folded: true },
  ],
  signup: [
    { title: "Registration", keys: ["signup.open", "signup.closedMessage"] },
    { title: "Account requirements", keys: ["signup.requireFullName", "signup.blockDisposable"] },
  ],
  trial: [
    { title: "Free trial", keys: ["trial.days", "trial.lessonCount", "trial.enabled"], pair: true },
    { title: "Curriculum access", keys: ["access.autoApproveScales", "access.scaleUnlockIntervalDays", "access.planGraceDays"] },
  ],
  phone: [
    { title: "New students", keys: ["phone.askAtSignup", "phone.verifyBySms"] },
    { title: "Existing students", keys: ["phone.promptExisting", "phone.promptSeconds"] },
  ],
  payments: [
    { title: "Prices & discounts", keys: ["pricing.monthlyPlanDollars", "pricing.extraClassPriceDollars", "pricing.term3DiscountPercent", "pricing.term6DiscountPercent", "pricing.familyDiscountPercent", "pricing.sharedClassDiscountPercent"], pair: true },
    { title: "Payment matching", keys: ["payments.emailAutoApprove", "payments.matchByAmount", "payments.amountMismatchNotice", "payments.askPhone", "payments.ignoreSenderNames"], folded: true },
    { title: "Due dates & overdue plans", keys: ["payments.installmentLeadDays", "payments.firstBillLapseDays", "payments.lapseAfterDays", "payments.overdueCreditGrace"], folded: true },
    { title: "Attendance & group changes", keys: ["attendance.autoChargeHours", "family.changeCooldownDays"], folded: true },
    { title: "Retired pricing", keys: ["payments.fifthClassPriceDollars"], folded: true },
  ],
  reminders: [
    { title: "Class reminders", keys: ["reminders.classDayBefore", "reminders.classHourBefore", "reminders.creditExpiryWarningDays"] },
    { title: "Practice", keys: ["reminders.practiceEnabled", "reminders.practiceDays"] },
    { title: "Your email", keys: ["reminders.adminDailySummary"] },
    { title: "Messages sent for you", keys: ["messages.autoWelcome", "messages.autoMissYou"] },
    { title: "Practice banner", keys: ["practice.promptSeconds", "practice.promptRepeatMinutes"], folded: true },
  ],
  teacher: [
    { title: "About you", keys: ["teacher.name", "teacher.introduction", "teacher.performance"] },
    { title: "Visibility", keys: ["teacher.visible"] },
    { title: "Next scale", keys: ["scales.autoApprove"] },
    { title: "Progress reports", keys: ["parents.seeTeacherNotes"] },
  ],
  atom: [
    { title: "Student chat", keys: ["atom.enabled", "atom.handoffEnabled", "atom.maxConversationMessages"] },
  ],
  security: [
    { title: "Sign-in attempts", keys: ["security.loginMaxAttempts", "security.loginLockoutMinutes", "security.failedLoginAlertThreshold"], pair: true },
    { title: "Email codes", keys: ["security.codeExpiryMinutes", "security.maxCodeAttempts", "security.codeIssueLimit", "security.codeIssueWindowMinutes"] },
  ],
};

const review = new Set([
  "payments.emailAutoApprove", "payments.matchByAmount", "payments.overdueCreditGrace",
  "teacher.visible", "phone.verifyBySms", "access.autoApproveScales", "signup.open",
]);

export function needsReview(key: string) {
  return review.has(key);
}

export function displaySetting(def: SettingDef, value: SettingValue): string {
  if (def.type === "toggle") return value ? "On" : "Off";
  if (def.type === "text") {
    if (!value) return "None";
    if (def.key === "payments.ignoreSenderNames") {
      const count = String(value).split(",").filter((name) => name.trim()).length;
      return `${count} ${count === 1 ? "name" : "names"}`;
    }
    return String(value);
  }
  if (def.unit === "dollars") return `$${value.toLocaleString("en-US")}`;
  if (def.unit === "percent") return `${value}%`;
  if (value === 0) {
    if (["booking.minNoticeHours", "family.changeCooldownDays"].includes(def.key)) return "None";
    if (["security.failedLoginAlertThreshold", "attendance.autoChargeHours"].includes(def.key)) return "Off";
  }
  const unit = def.unit ?? "";
  const singular = unit === "tries" ? "try" : unit.replace(/s$/, "");
  return `${value} ${value === 1 ? singular : unit}`.trim();
}

// The mobile index shows one saved rule only when it has an unambiguous
// meaning. Mixed policies (notifications and billing) stay in the detail view.
export function settingSummary(area: SettingCategory, saved: Record<string, SettingValue>): string | null {
  switch (area) {
    case "booking":
      if (saved["booking.paused"]) return "Paused";
      return saved["booking.requestMode"] ? "By request" : "Direct";
    case "cancellation": {
      if (!saved["cancel.studentCanCancel"] && !saved["cancel.studentCanReschedule"]) return "Teacher only";
      const hours = saved["cancel.cutoffHours"];
      return hours === 0 ? "No notice" : `${hours} h notice`;
    }
    case "discord":
      return saved["discord.enabled"] ? "Calls on" : "Calls off";
    case "signup":
      return saved["signup.open"] ? "Open" : "Closed";
    case "trial": {
      const days = saved["trial.days"];
      return saved["trial.enabled"] ? `${days} ${days === 1 ? "day" : "days"}` : "Trial off";
    }
    case "phone":
      return saved["phone.askAtSignup"] ? "Required" : "Optional";
    case "teacher":
      return teacherProfile(saved) ? "Public" : "Hidden";
    case "atom":
      return saved["atom.enabled"] ? "On" : "Off";
    default:
      return null;
  }
}

function words(value: string) {
  return value.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function matchesSetting(def: SettingDef, area: string, query: string) {
  const section = SETTING_SECTIONS[def.category].find((s) => s.keys.includes(def.key))?.title ?? "";
  const text = words([area, section, def.key, def.label, def.help, def.type === "number" ? def.unit : ""].join(" "));
  return words(query).split(" ").every((term) => text.includes(term));
}
