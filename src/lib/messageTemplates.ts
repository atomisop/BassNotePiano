/**
 * The things a teacher says most often, ready to send (2026-12-30). A template only fills the message sheet's title and words; the
 * teacher reads and can change them before Send. Pure, so the wording is tested. `first` is the student's first name.
 */
export interface MessageTemplate {
  id: string;
  /** The chip's label. */
  label: string;
  title: string;
  body: string;
}

export function messageTemplates(first: string): MessageTemplate[] {
  const name = first.trim() || "there";
  return [
    { id: "late", label: "Running late", title: "Running a few minutes late", body: `Hi ${name}, I am running a few minutes late for our class. Please stay on, I will join as soon as I can. You will get your full time.` },
    { id: "soon", label: "Class starts soon", title: "Your class starts in 10 minutes", body: `Hi ${name}, your class starts in about 10 minutes. Have your instrument ready and join the call when you can.` },
    { id: "makeup", label: "Book your makeup", title: "You have a makeup class to book", body: `Hi ${name}, you still have a makeup class waiting. Its credit does not expire. Open Lessons in the app and pick a time that works for you.` },
    { id: "great", label: "Great work", title: "Great work today", body: `Hi ${name}, great work in class today. Keep up the daily practice this week and we will build on it next time.` },
    { id: "welcome", label: "Welcome", title: "Welcome to Bass Note Piano", body: `Hi ${name}, welcome. Before your first class: connect Discord in the app (that is where we meet), have your instrument ready, and open Lessons to see your class time. Reply here if anything is unclear.` },
    { id: "report", label: "Progress report", title: "Your progress report is ready", body: `Hi ${name}, your progress report for this month is ready. Open Profile in the app and tap "This month's progress report" to read or print it.` },
    { id: "miss", label: "We miss you", title: "We miss you in class", body: `Hi ${name}, it has been a while since your last class and I wanted to check in. Whenever you are ready, your place is here. Reply to this message and we will find a time that works.` },
    { id: "review", label: "Ask for a review", title: "Would you share a few words?", body: `Hi ${name}, you have come a long way and I am proud of the work you put in. If you have a minute, a short review of your classes would mean a lot and helps other students find the studio. Thank you.` },
    { id: "practice", label: "Practice nudge", title: "A little practice goes a long way", body: `Hi ${name}, I have not seen much practice this week. Ten minutes a day is enough to keep moving. Open Practice in the app when you have a moment.` },
  ];
}

/**
 * The things a teacher writes most often in a lesson note (2026-12-30). A chip adds its line to the note box; the teacher finishes
 * the sentence. Kept short on purpose: a note is about one student and one class.
 */
export const NOTE_STARTERS: { label: string; text: string }[] = [
  { label: "Worked on", text: "Worked on: " },
  { label: "Homework", text: "Homework: " },
  { label: "Went well", text: "Went well: " },
  { label: "Next time", text: "Next time: " },
  { label: "Arrived late", text: "Arrived late." },
  { label: "Left early", text: "Left early." },
];

/** Adds a starter to what is already in the note box, on its own line. */
export function addNoteStarter(draft: string, text: string): string {
  const current = draft.replace(/\s+$/, "");
  return current ? `${current}\n${text}` : text;
}
