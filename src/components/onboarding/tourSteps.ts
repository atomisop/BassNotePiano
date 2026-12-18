// Pure content, kept separate from the tour engine so the steps read like
// a checklist and are easy to add to/reorder without touching any of the
// positioning/rendering logic in OnboardingTour.tsx.
//
// `target` is a data-tour value, the nav ones (nav-*) live on AppDock's
// links, nav-profile on TopBar's avatar link, notification-bell on
// NotificationBell. (Sidebar/MobileTabBar/MoreSheet carry old copies of
// some of these too, a leftover from before AppDock replaced them, inert,
// since nothing renders those components anymore.) Steps with no target
// render as a centered card with no spotlight (used for the opening and
// closing steps). If a step's target isn't found in the DOM, the tour
// skips straight past it rather than getting stuck, see OnboardingTour's
// findStep().
export interface TourStep {
  id: string;
  target: string | null;
  title: string;
  body: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    target: null,
    title: "Welcome to Bass Note Piano",
    body: "Home shows your next step, your progress and your upcoming class. Here’s a quick look around.",
  },
  {
    id: "roadmap",
    target: "nav-roadmap",
    title: "Your roadmap",
    body: "Your course, one scale at a time. Read each module, practice, take the quiz, and your teacher opens the next scale.",
  },
  {
    id: "practice",
    target: "nav-practice",
    title: "Practice at your pace",
    body: "Warm up with finger exercises or play on the virtual piano. Come back each day to build your streak.",
  },
  {
    id: "lessons",
    target: "nav-lessons",
    title: "Online lessons",
    body: "Book a class with your teacher, check the time and join on Discord from Lessons.",
  },
  {
    id: "more",
    target: "nav-more",
    title: "More places to explore",
    body: "Find friends, check the leaderboard or read your mail. You can also manage your plan and settings here.",
  },
  {
    id: "friends",
    target: "nav-friends",
    title: "Friends",
    body: "Add friends by username, tap one to see their practice, and send a nudge to practice together.",
  },
  {
    id: "bell",
    target: "notification-bell",
    title: "Notifications",
    body: "Payments, announcements and your chat with the studio all land here. Open the Support tab any time you need help.",
  },
  {
    id: "profile",
    target: "nav-profile",
    title: "Your profile",
    body: "Badges, streaks, and your photo live here. This is what other students see.",
  },
  {
    id: "settings",
    target: "nav-settings",
    title: "Settings",
    body: "Manage your password, notification preferences, and purchase history.",
  },
  {
    id: "done",
    target: null,
    title: "You're all set",
    body: "Replay this tour any time from Settings → Tutorials.",
  },
];
