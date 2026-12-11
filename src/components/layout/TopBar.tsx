import { NotificationBell } from "@/components/notifications/NotificationBell";
import { StudentNotesPanel } from "@/components/admin/StudentNotesPanel";
import { AdminAttendanceQuickPanel } from "@/components/admin/AdminAttendanceQuickPanel";
import { DockProfile } from "./DockProfile";
import { AdminTopLink } from "./AdminTopLink";
import { AdminViewSwitch } from "./AdminViewSwitch";
import { Breadcrumb } from "./Breadcrumb";
import { FriendsTopLink } from "./FriendsTopLink";
import { AskAiButton } from "./AskAiButton";
import { SearchButton, SearchIconButton, ThemeButton } from "./TopBarTools";
import { LiquidTopBar, type TopBarSlot } from "./LiquidTopBar";
import { LearnerCredits, LearnerStreak } from "./LearnerTally";
import { AdminAlertsButton } from "./AdminAlertsButton";
import type { SidebarCard } from "@/lib/sidebarCards";
import { BrandMark } from "./BrandMark";
import { BarTitle } from "./BarTitle";

/**
 * The user's real photo, fetched here rather than read off the session,
 * `image` is deliberately excluded from the JWT (see `auth.ts`'s
 * `loadEntitlements` comment: it can be a multi-KB base64 data URI, and
 * that's too large for a session cookie). Same "fetch it directly from the
 * DB" convention `/profile` already uses, not a new pattern.
 *
 * Just the data fetch, ProfileMenu (client) owns the actual dropdown, since
 * open/close state and outside-click handling can't live in a Server
 * Component.
 */
export function TopBar({ isAdmin, isOwner, alertCards = [] }: { isAdmin: boolean; isOwner: boolean; alertCards?: SidebarCard[] }) {
  // Needs you's "classes to mark", for the attendance shortcut's badge (the alerts list carries the same row).
  const needs = alertCards.find((c) => c.kind === "needsYou");
  const toMark = needs && needs.kind === "needsYou" ? (needs.items.find((i) => i.id === "unmarked")?.count ?? 0) : 0;
  // fixed, not in-flow: this used to be a plain flex child (relative z-30)
  // that never scrolled away purely because it sat outside `<main>`'s own
  // scroll area in `(dashboard)/layout.tsx`, structurally sound, but a
  // visitor reported it disappearing anyway on the way back from "on-screen
  // stuff" (a full-bleed view, lesson video, a nav overlay, that never
  // fully released whatever was covering it). Rather than chase that one
  // specific culprit, it's fixed to the true viewport top now, by direct
  // instruction ("making it permanent... gives freedom to navigate to the
  // homepage from any screen"), nothing can leave it stuck hidden again,
  // since it no longer depends on any other component correctly restoring
  // its own state to reveal it.
  //
  // z-[45]: above AppDock/Atom/every other floating-chrome overlay in the
  // app (all z-40 or below), so a repeat of the same class of bug can't
  // cover it again, but still below every real modal dialog (WhatsNewModal,
  // the Zelle/Quiz/ProOverride progression modals, MoreSheet, CommandMenu,
  // all z-50; OnboardingTour's own full-tour overlay higher still at
  // z-[60]), which stay genuinely blocking: a payment or quiz in progress
  // shouldn't be navigable away from via a topbar floating on top of its
  // own scrim.
  //
  // `(dashboard)/layout.tsx` adds `pt-16` to this header's old flex parent
  // to reserve the 64px this now paints over instead of occupying in flow.
  // Order on a computer: where you are, your numbers, the tools, then what is waiting for you and your picture last.
  const slots: TopBarSlot[] = [
    // The page path, where the water drop rests between taps. From lg up only, as before.
    // Phones: the logo is the pill's first item, so the logo and every button sit on one long pill like the dock (2026-11-29, owner).
    { label: "Home", node: <BrandMark />, fx: "none", className: "md:hidden! topbar-logo-slot" },
    { label: "Where you are", node: <Breadcrumb />, fx: "none", className: "max-lg:hidden! px-3!" },
    // A streak and class credits mean nothing to an admin (they were always 0; audit A5). The streak shows on Home on a phone.
    ...(isAdmin
      ? []
      : [
          { label: "Streak", node: <LearnerStreak />, fx: "glow" as const, className: "max-md:hidden!" },
          { label: "Credits", node: <LearnerCredits />, fx: "pop" as const },
        ]),
    // Ask AI lives at the foot of the sidebar on a computer; when the admin's sidebar is too tall it comes back here (html[data-atom-top]).
    // The owner's bar also holds the Admin switch, so on a phone Ask AI is its icon alone to keep the picture in view.
    { label: "Ask AI", node: <AskAiButton compactOnPhones={isOwner} />, fx: "pop", className: "topbar-atom-slot" },
    { label: "Search", node: <SearchButton />, fx: "spin", className: "max-lg:hidden!" },
    { label: "Search", node: <SearchIconButton />, fx: "spin", className: "lg:hidden!" },
    { label: "Theme", node: <ThemeButton />, fx: "spin", className: "max-lg:hidden!" },
    // Owner only: the teacher's notes on each student, and quick Present / No-show for today's classes.
    ...(isOwner
      ? [
          { label: "Student notes", node: <StudentNotesPanel />, fx: "wave" as const, className: "max-md:hidden!" },
          { label: "Attendance", node: <AdminAttendanceQuickPanel initialToMark={toMark} />, fx: "drop" as const, className: "max-md:hidden!" },
        ]
      : []),
    // An admin's Friends and Admin shortcuts are reached from the sidebar and the profile menu; they stay mounted for that menu only.
    ...(isAdmin
      ? [
          { label: "Friends", node: <FriendsTopLink />, fx: "none" as const, className: "hidden!" },
          { label: "Admin", node: <AdminTopLink />, fx: "none" as const, className: "hidden!" },
        ]
      : []),
    { label: "Notifications", node: <NotificationBell />, fx: "wave", className: "max-md:hidden!" },
    ...(isAdmin ? [{ label: "Alerts", node: <AdminAlertsButton cards={alertCards} />, fx: "pop" as const, className: "max-md:hidden!" }] : []),
    // The owner's Admin switch sits right beside their picture, at every width (2026-12-11, the owner).
    ...(isOwner ? [{ label: "Admin view", node: <AdminViewSwitch />, fx: "none" as const }] : []),
    { label: "Profile", node: <DockProfile isAdmin={isAdmin} placement="down" />, fx: "pop" },
  ];

  return (
    <>
    {/* The floating card behind the phone top bar (and, in the admin, behind the section bar and tabs too). */}
    <div aria-hidden data-topglass="" className="top-card" />
    <header data-topbar="" className="topbar-shell pad-safe-x pointer-events-auto fixed inset-x-0 top-0 z-[45] px-5 pt-[calc(var(--card-top)+0.375rem)] pb-4 md:pointer-events-none md:px-3 md:pt-[max(0.375rem,env(safe-area-inset-top))] md:pb-0">
      {/* Phones: the top is one flat, edge to edge strip in the page's own colour (no island, border or shadow), so the logo, buttons and
          page title read as part of the page and the whole strip moves together when you pull to refresh. From md up there is no bar at
          all: the logo and each button float on their own over the page, which scrolls under them. */}
      <div data-glass="" className="pointer-events-auto relative flex min-h-12 w-full flex-wrap items-center justify-between gap-x-2 px-4 md:h-12 md:flex-nowrap md:rounded-full min-[360px]:gap-x-3 min-[360px]:px-4 md:mx-auto md:w-fit md:max-w-full md:justify-start md:gap-5 md:px-3">
      {/* Every control in ONE liquid glass navbar (2026-11-29, the owner): a pill at every width. On a phone it spans the screen like the
          dock, with the logo first and the credits, Ask AI and the picture at the far end, and the page shows around it; from md up the
          sidebar holds the logo and the pill sits centred. Each control is mounted once and only its slot is hidden where it does not
          belong (the profile menu opens the panels of the rest on a phone), so nothing is counted or opened twice. */}
      <div className="relative z-10 flex items-center max-md:w-full">
        <LiquidTopBar slots={slots} />
      </div>
      <BarTitle />
      {/* The admin's section bar and tabs are moved in here on phones (AdminBarSlot.tsx). */}
      <div id="bar-admin-slot" data-bar-slot="" className="mt-2 basis-full empty:mt-0 md:hidden" />
      </div>
    </header>
    </>
  );
}

