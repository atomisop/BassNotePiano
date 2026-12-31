import { videoLink } from "./teacherProfile";

// Every admin-controllable setting, in one list. The admin page
// (a client component) and the server code that enforces each one read the same
// definitions. A setting only belongs here if some code actually reads it.

export type SettingValue = boolean | number | string;

interface BaseDef {
  key: string;
  category: SettingCategory;
  label: string;
  help: string;
  /** Overrides the stored AppSetting key (used for switches that existed before this page). */
  storageKey?: string;
}
export interface ToggleDef extends BaseDef {
  type: "toggle";
  default: boolean;
}
export interface NumberDef extends BaseDef {
  type: "number";
  default: number;
  min: number;
  max: number;
  unit?: string;
}
export interface TextDef extends BaseDef {
  type: "text";
  default: string;
  maxLength: number;
  multiline?: boolean;
  /** True when saving nothing is fine (the setting is a list that can be empty). */
  allowEmpty?: boolean;
  /** When set, a saved value must match this. `patternHint` is the message shown when it does not. */
  pattern?: RegExp;
  patternHint?: string;
}
export type SettingDef = ToggleDef | NumberDef | TextDef;

export const SETTING_CATEGORIES = [
  { id: "booking", label: "Booking", blurb: "Requests, availability and notice" },
  { id: "cancellation", label: "Class changes", blurb: "Cancellations and rescheduling" },
  { id: "discord", label: "Discord", blurb: "Calls, invitations and reminders" },
  { id: "trial", label: "Trial & access", blurb: "Trials, lessons and scale unlocks" },
  { id: "signup", label: "Sign-up", blurb: "New accounts and registration rules" },
  { id: "phone", label: "Phone numbers", blurb: "Verification and account reminders" },
  { id: "teacher", label: "Teacher profile", blurb: "Public introduction and performance" },
  { id: "payments", label: "Payments & plans", blurb: "Prices, payment matching and due dates" },
  { id: "reminders", label: "Notifications", blurb: "Class reminders and practice alerts" },
  { id: "atom", label: "Support", blurb: "Atom and conversations with staff" },
  { id: "security", label: "Sign-in security", blurb: "Passwords and email codes" },
] as const;
export type SettingCategory = (typeof SETTING_CATEGORIES)[number]["id"];

export const SETTING_DEFS: SettingDef[] = [
  // ---- Booking
  { key: "booking.paused", category: "booking", type: "toggle", default: false, label: "Pause new bookings", help: "Students keep the classes they’ve already booked." },
  { key: "booking.requestMode", category: "booking", type: "toggle", default: false, label: "Approve booking requests", help: "Students request a time. Confirm or decline it in Schedule. When this is off, students book directly." },
  { key: "booking.emailOwnerOnRequest", category: "booking", type: "toggle", default: true, label: "Email me new requests", help: "Only applies when you approve booking requests." },
  { key: "booking.pausedMessage", category: "booking", type: "text", default: "Booking is paused for now. Please check back soon.", maxLength: 200, label: "Message while booking is paused", help: "Students see this when they try to book." },
  { key: "booking.allowSameDay", category: "booking", type: "toggle", default: true, label: "Same-day booking", help: "Turn this off to limit bookings to tomorrow or later, Eastern time." },
  { key: "booking.minNoticeHours", category: "booking", type: "number", default: 0, min: 0, max: 168, unit: "hours", label: "Minimum notice", help: "How early a student must book. Enter 0 for no minimum." },
  { key: "booking.horizonWeeks", category: "booking", type: "number", default: 8, min: 1, max: 12, unit: "weeks", label: "Book ahead", help: "How many weeks of available times students can see." },
  { key: "booking.perHourLimit", category: "booking", type: "number", default: 20, min: 1, max: 100, unit: "per hour", label: "Attempts per student", help: "Limit how often one student can try to book in an hour." },
  { key: "booking.allowFamily", category: "booking", type: "toggle", default: true, label: "Family bookings", help: "Allow more than one student on a booking." },
  { key: "booking.notifyAdminOnBooking", category: "booking", type: "toggle", default: true, label: "Notify admins of new bookings", help: "Admins get an email and an alert in the app." },

  // ---- Cancel and reschedule
  { key: "cancel.studentCanCancel", category: "cancellation", type: "toggle", default: true, label: "Students can cancel", help: "When off, students need to contact you to cancel a class." },
  { key: "cancel.cutoffHours", category: "cancellation", type: "number", default: 6, min: 0, max: 168, unit: "hours", label: "Notice for class changes", help: "Applies to cancellations and rescheduling across the app, including the FAQ and terms." },
  { key: "cancel.studentCanReschedule", category: "cancellation", type: "toggle", default: true, label: "Students can reschedule", help: "When off, students need to contact you to change a class time." },

  // ---- Trial and access
  { key: "trial.enabled", category: "trial", type: "toggle", default: true, label: "Offer a free trial", help: "Each new student gets one trial. You can also grant a trial from a student’s profile." },
  { key: "trial.days", category: "trial", type: "number", default: 3, min: 1, max: 30, unit: "days", label: "Trial length", help: "Applies to new trials. Pricing, the FAQ and terms reflect this change." },
  { key: "trial.lessonCount", category: "trial", type: "number", default: 3, min: 1, max: 20, unit: "lessons", label: "Trial lessons", help: "How many lessons students can open in the first scale." },
  { key: "access.planGraceDays", category: "trial", type: "number", default: 3, min: 0, max: 30, unit: "days", label: "Access after a plan ends", help: "How long students can keep using the curriculum after their paid period." },
  { key: "access.scaleUnlockIntervalDays", category: "trial", type: "number", default: 7, min: 0, max: 60, unit: "days", label: "Time between scales", help: "The earliest a student can qualify for the next scale." },
  { key: "access.autoApproveScales", category: "trial", type: "toggle", default: false, storageKey: "auto_approve_scales", label: "Unlock scales automatically", help: "Students who qualify can continue without your approval." },

  // ---- Sign-up
  { key: "signup.open", category: "signup", type: "toggle", default: true, label: "Accept new students", help: "Closing registration leaves existing accounts alone." },
  { key: "signup.closedMessage", category: "signup", type: "text", default: "New sign-ups are closed right now. Please check back soon.", maxLength: 200, label: "Registration closed message", help: "Visitors see this on the sign-up page when you close registration." },
  { key: "signup.requireFullName", category: "signup", type: "toggle", default: true, label: "Require first and last names", help: "Turn this off to accept a single name." },
  { key: "phone.askAtSignup", category: "phone", type: "toggle", default: true, label: "Require a phone number", help: "New students need a valid number that no other account uses. Text verification is separate." },
  { key: "phone.verifyBySms", category: "phone", type: "toggle", default: false, label: "Verify numbers by text", help: "New students must enter a six-digit code. This requires Plivo and costs money per text." },
  { key: "signup.blockDisposable", category: "signup", type: "toggle", default: true, label: "Block disposable email addresses", help: "Reject new accounts with temporary email addresses." },

  { key: "phone.promptExisting", category: "phone", type: "toggle", default: true, label: "Remind existing students", help: "Ask for a missing or unverified number once a day. Students can keep using the app." },
  { key: "phone.promptSeconds", category: "phone", type: "number", default: 8, min: 3, max: 30, unit: "seconds", label: "Phone reminder duration", help: "How long the reminder stays on screen." },

  // ---- Security
  { key: "security.loginMaxAttempts", category: "security", type: "number", default: 8, min: 3, max: 50, unit: "tries", label: "Failed attempts per account", help: "Lock the account after this many wrong passwords within the lockout period." },
  { key: "security.loginLockoutMinutes", category: "security", type: "number", default: 15, min: 1, max: 240, unit: "minutes", label: "Lockout period", help: "How long failed attempts count and how long an account stays locked." },
  { key: "security.failedLoginAlertThreshold", category: "security", type: "number", default: 30, min: 0, max: 1000, unit: "tries", label: "Failed sign-ins before an alert", help: "Counts all accounts over one hour. You’ll get at most one alert an hour. Enter 0 to turn alerts off." },
  { key: "security.codeExpiryMinutes", category: "security", type: "number", default: 10, min: 2, max: 60, unit: "minutes", label: "Code expires after", help: "How long a six-digit email code works." },
  { key: "security.maxCodeAttempts", category: "security", type: "number", default: 5, min: 1, max: 20, unit: "tries", label: "Attempts per code", help: "Cancel a code after this many incorrect entries." },
  { key: "security.codeIssueLimit", category: "security", type: "number", default: 5, min: 1, max: 30, unit: "codes", label: "Code requests allowed", help: "Limit requests for each email address and purpose during the request period." },
  { key: "security.codeIssueWindowMinutes", category: "security", type: "number", default: 15, min: 1, max: 120, unit: "minutes", label: "Request period", help: "How long code requests count toward the limit." },

  // ---- Reminders and alerts
  { key: "reminders.classDayBefore", category: "reminders", type: "toggle", default: true, label: "The day before class", help: "Remind students about tomorrow’s class." },
  { key: "reminders.classHourBefore", category: "reminders", type: "toggle", default: true, label: "Just before class", help: "Let students know their class starts soon." },
  { key: "reminders.practiceEnabled", category: "reminders", type: "toggle", default: true, label: "Practice reminders", help: "Remind students by email, in the app and with a banner. Students can opt out." },
  { key: "reminders.practiceDays", category: "reminders", type: "text", default: "1,3,7,14,30", maxLength: 40, pattern: /^\d{1,3}(\s*,\s*\d{1,3})*$/, patternHint: "Use whole numbers separated by commas, such as 1,3,7,14,30.", label: "Days without practice", help: "Enter the days to send a reminder, separated by commas. For example, 1,3,7." },
  { key: "reminders.creditExpiryWarningDays", category: "reminders", type: "number", default: 5, min: 1, max: 30, unit: "days", label: "Credit expiry notice", help: "Warn students before their credits expire." },
  { key: "practice.promptSeconds", category: "reminders", type: "number", default: 10, min: 3, max: 30, unit: "seconds", label: "Practice reminder duration", help: "How long the reminder stays on screen." },
  { key: "practice.promptRepeatMinutes", category: "reminders", type: "number", default: 60, min: 5, max: 1440, unit: "minutes", label: "Repeat practice reminder after", help: "Show it again if the student is still here and hasn’t practiced." },
  { key: "reminders.adminDailySummary", category: "reminders", type: "toggle", default: true, label: "Email my morning summary", help: "Send the daily studio summary to the owner." },

  // ---- Discord
  { key: "discord.enabled", category: "discord", type: "toggle", default: true, label: "Private class calls", help: "Open a private Discord channel for each class." },
  { key: "discord.openBeforeMinutes", category: "discord", type: "number", default: 5, min: 1, max: 60, unit: "minutes", label: "Open before class", help: "How early the studio creates the private Discord channel." },
  { key: "discord.closeAfterMinutes", category: "discord", type: "number", default: 5, min: 0, max: 120, unit: "minutes", label: "Close after class", help: "How long the channel stays open after class ends." },
  { key: "discord.addOwner", category: "discord", type: "toggle", default: true, label: "Give me access to each call", help: "Uses your connected Discord account." },
  { key: "discord.notifyOwner", category: "discord", type: "toggle", default: true, label: "Send me the join link", help: "Notify me in the app as soon as a call opens." },
  { key: "discord.notifyStudents", category: "discord", type: "toggle", default: true, label: "Send students the join link", help: "Notify students in the app as soon as their call opens." },
  { key: "discord.autoMove", category: "discord", type: "toggle", default: true, label: "Move students into the call", help: "Only people already in a voice channel can move. Discord checks each minute until 15 minutes after class starts." },
  { key: "discord.promptEnabled", category: "discord", type: "toggle", default: true, label: "Remind students to connect Discord", help: "Show a reminder until they connect their account." },
  { key: "discord.promptSeconds", category: "discord", type: "number", default: 8, min: 3, max: 30, unit: "seconds", label: "Discord reminder duration", help: "How long the reminder stays on screen." },
  { key: "discord.promptRepeatMinutes", category: "discord", type: "number", default: 10, min: 1, max: 1440, unit: "minutes", label: "Repeat Discord reminder after", help: "Show it again if the student is still here and hasn’t connected." },
  { key: "discord.testChannelMinutes", category: "discord", type: "number", default: 10, min: 1, max: 60, unit: "minutes", label: "Test call duration", help: "How long a test call from Lessons stays open." },

  // ---- Payments
  { key: "payments.installmentLeadDays", category: "payments", type: "number", default: 7, min: 0, max: 30, unit: "days", label: "Early installment payments", help: "How many days before the due date a student can pay the next installment." },
  { key: "payments.emailAutoApprove", category: "payments", type: "toggle", default: true, label: "Approve matching bank emails", help: "When off, receipts still arrive but you review every payment." },
  { key: "payments.amountMismatchNotice", category: "payments", type: "toggle", default: true, label: "Flag incorrect amounts to students", help: "Tell a student if a payment in their name differs from the amount due." },
  { key: "payments.matchByAmount", category: "payments", type: "toggle", default: true, label: "Match by amount alone", help: "If code, name and phone don’t match, approve a single recent bill for the exact amount unless the sender matches another account. You can review it in unchecked payments." },
  { key: "payments.fifthClassPriceDollars", category: "payments", type: "number", default: 55, min: 0, max: 200, unit: "dollars", label: "Fifth class price (retired)", help: "This old setting has no effect on current plans." },
  { key: "pricing.monthlyPlanDollars", category: "payments", type: "number", default: 220, min: 20, max: 2000, unit: "dollars", label: "Base plan price", help: "Applies to new plans and plan changes. Current students keep their price. Preview prices to see what students pay after rounding." },
  { key: "pricing.term3DiscountPercent", category: "payments", type: "number", default: 10, min: 0, max: 60, unit: "percent", label: "3-month discount", help: "Applies to new 3-month plans." },
  { key: "pricing.term6DiscountPercent", category: "payments", type: "number", default: 20, min: 0, max: 70, unit: "percent", label: "6-month discount", help: "Applies to new 6-month plans." },
  { key: "pricing.familyDiscountPercent", category: "payments", type: "number", default: 10, min: 0, max: 50, unit: "percent", label: "Group discount", help: "Extra discount per student on new group plans." },
  { key: "pricing.sharedClassDiscountPercent", category: "payments", type: "number", default: 10, min: 0, max: 90, unit: "percent", label: "Shared class discount", help: "Off for each person who shares one weekly class with someone of their family or group. Applies when it is turned on for a plan. 0 turns it off." },
  { key: "pricing.extraClassPriceDollars", category: "payments", type: "number", default: 55, min: 1, max: 500, unit: "dollars", label: "Extra class price", help: "Price of one class outside a weekly plan." },
  { key: "payments.askPhone", category: "payments", type: "toggle", default: false, label: "Check the sender’s phone number", help: "Before showing a payment code, ask for the number used to pay. It must match the student’s account. Some banks omit phone numbers." },
  { key: "payments.ignoreSenderNames", category: "payments", type: "text", default: "", allowEmpty: true, maxLength: 300, label: "Ignore transfers from", help: "Enter full names separated by commas. Exact matches are skipped unless the note includes a payment code." },
  { key: "payments.firstBillLapseDays", category: "payments", type: "number", default: 2, min: 1, max: 14, unit: "days", label: "Hold an unpaid weekly time", help: "Release the time and cancel the plan if the first payment hasn’t arrived by then." },
  { key: "attendance.autoChargeHours", category: "payments", type: "number", default: 48, min: 0, max: 240, unit: "hours", label: "Charge unmarked classes after", help: "Count an unmarked class as attended after this many hours from its start. You’ll get an alert beforehand. Enter 0 to turn this off." },
  { key: "family.changeCooldownDays", category: "payments", type: "number", default: 60, min: 0, max: 365, unit: "days", label: "Wait between group plans", help: "How long a student must wait to start another group plan after joining one. Enter 0 for no wait." },
  { key: "payments.lapseAfterDays", category: "payments", type: "number", default: 7, min: 1, max: 60, unit: "days", label: "Cancel overdue plans after", help: "Cancel a late plan only if no payment is under review." },
  { key: "payments.overdueCreditGrace", category: "payments", type: "toggle", default: true, label: "Allow one class on an overdue bill", help: "Returning students can take one weekly class on credit. Further classes wait for payment. The normal cancellation deadline still applies." },

  // ---- Atom and support
  { key: "atom.enabled", category: "atom", type: "toggle", default: true, label: "Let Atom answer questions", help: "When off, students can still ask for a person if staff chat is available." },
  { key: "teacher.name", category: "teacher", type: "text", default: "", allowEmpty: true, maxLength: 60, label: "Display name", help: "Use the name students know you by. Your account name stays private." },
  { key: "teacher.introduction", category: "teacher", type: "text", default: "", allowEmpty: true, maxLength: 360, multiline: true, label: "Introduction", help: "Tell students what you play and what you’ll work on together in a first lesson." },
  { key: "teacher.performance", category: "teacher", type: "text", default: "", allowEmpty: true, maxLength: 500, label: "YouTube video", help: "Optional. Link to a performance or lesson you have permission to share publicly." },
  { key: "teacher.visible", category: "teacher", type: "toggle", default: false, label: "Show on the website", help: "When on, your saved profile and any changes are visible on Home and Classes. Turn this off to edit privately." },
  { key: "parents.seeTeacherNotes", category: "teacher", type: "toggle", default: false, label: "Parents read your notes", help: "When on, a parent's copy of their kid's progress report includes your notes that are not hidden from the student. Hidden notes stay private either way." },
  { key: "messages.autoWelcome", category: "reminders", type: "toggle", default: false, label: "Welcome new students by itself", help: "When a student's first plan payment is approved, they get your Welcome message once, in the app and by email." },
  { key: "messages.autoMissYou", category: "reminders", type: "toggle", default: false, label: "Write to students who went quiet", help: "A student with no plan and nothing booked, whose last class was 45 to 180 days ago, gets your We miss you message once." },
  { key: "booking.maxClassesPerDay", category: "booking", type: "number", default: 0, min: 0, max: 40, unit: "classes", label: "Most classes in a day", help: "Students cannot book a day that already has this many classes. Enter 0 for no limit. You can still book any day yourself." },
  { key: "scales.autoApprove", category: "teacher", type: "toggle", default: false, label: "Open the next scale by itself", help: "When a student has finished a scale's checklist and a week has passed since their last one opened, the next scale opens without waiting for you. Off, you approve each one." },
  { key: "atom.maxConversationMessages", category: "atom", type: "number", default: 20, min: 4, max: 40, unit: "messages", label: "Recent messages per answer", help: "How many messages Atom reads for context. Fewer messages cost less." },
  { key: "atom.handoffEnabled", category: "atom", type: "toggle", default: true, label: "Let students ask for a person", help: "Allow students to start a conversation with staff from Atom." },

  // ---- Learning
];

/**
 * The definitions as the browser may receive them. A RegExp cannot cross from a server page to a client
 * component (Next refuses to render the page), and the browser never checks it: the server does, on save.
 */
export const CLIENT_SETTING_DEFS: SettingDef[] = SETTING_DEFS.map((d) => {
  const { pattern: _pattern, ...rest } = d as SettingDef & { pattern?: RegExp };
  return rest as SettingDef;
});

export const SETTING_BY_KEY: Record<string, SettingDef> = Object.fromEntries(SETTING_DEFS.map((d) => [d.key, d]));

export function storageKeyOf(def: SettingDef): string {
  return def.storageKey ?? `setting:${def.key}`;
}

/** Turns stored text into a typed value, falling back to the default when it is missing or out of range. */
export function parseSetting(def: SettingDef, raw: string | undefined): SettingValue {
  if (raw === undefined) return def.default;
  if (def.type === "toggle") return raw === "1";
  if (def.type === "number") {
    const n = Number(raw);
    return Number.isFinite(n) && n >= def.min && n <= def.max ? n : def.default;
  }
  return raw.slice(0, def.maxLength);
}

export function serializeSetting(def: SettingDef, value: unknown): string {
  if (def.type === "toggle") return value === true ? "1" : "0";
  if (def.type === "number") {
    const n = Number(value);
    if (!Number.isFinite(n) || n < def.min || n > def.max) throw new Error(`${def.label} must be between ${def.min} and ${def.max}.`);
    return String(Math.round(n));
  }
  const text = String(value ?? "").trim();
  if (!text && !def.allowEmpty) throw new Error(`${def.label} cannot be empty.`);
  if (text.length > def.maxLength) throw new Error(`${def.label} can be ${def.maxLength} characters at most.`);
  if (def.key === "teacher.performance" && text) {
    const link = videoLink(text);
    if (!link) throw new Error("Paste an https link to one YouTube video.");
    return link;
  }
  if (def.pattern && !def.pattern.test(text)) throw new Error(def.patternHint ?? `${def.label} is not in the right format.`);
  return text;
}
