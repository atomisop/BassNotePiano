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
    { id: "practice", label: "Practice nudge", title: "A little practice goes a long way", body: `Hi ${name}, I have not seen much practice this week. Ten minutes a day is enough to keep moving. Open Practice in the app when you have a moment.` },
  ];
}
