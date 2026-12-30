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
import { LearnerCredits, LearnerStreak } from "./LearnerTally";
import { AdminAlertsButton } from "./AdminAlertsButton";
import type { SidebarCard } from "@/lib/sidebarCards";
import { BrandMark } from "./BrandMark";
import { BarTitle } from "./BarTitle";


// The breadcrumb and tools stay in the same positions during navigation.
// Panels also listen for keyboard shortcuts and mobile profile-menu actions.
export function TopBar({ isAdmin, isOwner, alertCards = [] }: { isAdmin: boolean; isOwner: boolean; alertCards?: SidebarCard[] }) {
  const needs = alertCards.find((card) => card.kind === "needsYou");
  const toMark = needs?.kind === "needsYou" ? (needs.items.find((item) => item.id === "unmarked")?.count ?? 0) : 0;
  return (
    <header data-topbar="" className="topbar-shell">
      <div className="toolbar-line">
        <div className="toolbar-place">
          <div id="bar-back-slot" />
          <BrandMark />
          <Breadcrumb />
        </div>
        <div className="toolbar-tools" role="group" aria-label="Tools">
          <div className="toolbar-search"><SearchButton /></div>
          <div className="toolbar-find"><SearchIconButton /></div>
          {!isAdmin && (
            <div className="toolbar-progress">
              <LearnerStreak />
              <LearnerCredits />
            </div>
          )}
          <div className="toolbar-assistant"><AskAiButton compactOnPhones /></div>
          <div className="toolbar-theme"><ThemeButton /></div>
          {isOwner && (
            <>
              <div className="toolbar-notes"><StudentNotesPanel /></div>
            </>
          )}
          {isAdmin && <div hidden><FriendsTopLink /><AdminTopLink /></div>}
          <div className="toolbar-bell"><NotificationBell /></div>
          {isAdmin && <div className="toolbar-alerts"><AdminAlertsButton cards={alertCards} /></div>}
          {/* Attendance sits beside the switch at every width, phones included: it is the owner's most used tool between classes. */}
          {isOwner && <div className="toolbar-attendance"><AdminAttendanceQuickPanel initialToMark={toMark} /></div>}
          {isOwner && <AdminViewSwitch />}
          <DockProfile isAdmin={isAdmin} placement="down" />
        </div>
      </div>
      <BarTitle />
      <div id="bar-admin-slot" data-bar-slot="" className="md:hidden" />
    </header>
  );
}
