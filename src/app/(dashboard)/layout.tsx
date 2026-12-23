import "./navigation.css";
import "./course.css";
import { practiceBannerAllowed } from "@/lib/emailPreferences";
import { PullToRefreshMain } from "@/components/layout/PullToRefreshMain";
import { ScrollAssist } from "@/components/layout/ScrollAssist";
import { DeckStack } from "@/components/layout/DeckStack";
import { AutoRefresh } from "@/components/layout/AutoRefresh";
import { PreloadPages } from "@/components/layout/PreloadPages";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getActiveAnnouncementForUser } from "@/lib/announcements";
import { LATEST_ENTRY } from "@/lib/changelog";
import { NavPendingGate } from "@/components/layout/NavPendingGate";
import { SwipeBack } from "@/components/layout/SwipeBack";
import { AppDock } from "@/components/layout/AppDock";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { TopBar } from "@/components/layout/TopBar";
import { WhatsNewProvider } from "@/components/layout/WhatsNewProvider";
import { AnnouncementBanner } from "@/components/layout/AnnouncementBanner";
import { OnboardingTour } from "@/components/onboarding/OnboardingTour";
import { AddToHomePrompt } from "@/components/pwa/AddToHomePrompt";
import { LazyCommandMenu as CommandMenu } from "@/components/layout/LazyCommandMenu";
import { OwnerStarProvider } from "@/components/ui/OwnerStar";
import { isOwnerEmail, OWNER_EMAIL } from "@/lib/adminNotifications";
import { getBoolSetting, getNumberSetting } from "@/lib/siteSettings";
import { phoneVerifyMode } from "@/lib/phoneVerification";
import { TopBanners } from "@/components/ui/TopBanners";
import { BillBar } from "@/components/billing/BillBar";
import { NoticesSlot } from "@/components/layout/NoticesSlot";
import { MeStatusProvider } from "@/components/layout/MeStatusProvider";
import { getMeStatus } from "@/lib/meStatus";
import { getSidebarCards } from "@/lib/sidebarCards";
import { getAdminNavBadges } from "@/lib/admin";
import { getDisplayPricingConfig } from "@/lib/pricing";
import { getPersonalDiscount } from "@/lib/accountDiscounts";
import { PricingProvider } from "@/components/billing/PricingContext";
import { KidProfileBar, RememberThisAccount } from "@/components/layout/KidProfileBar";
import { switchMenuFor } from "@/lib/accountSwitch";
import { isManagedChildEmail } from "@/lib/planOfferRules";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/dashboard");

  // Everything the shell needs is asked for at once, not one after another (it ran on every page).
  const [user, activeAnnouncement, verifyMode, meStatus, owner, sidebarCards, pricing, personalDiscount] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.user.id }, select: { onboardingTourSeenAt: true, lastSeenPatchVersion: true, phone: true, phoneVerifiedAt: true, phoneRequired: true, discordId: true, notifyEmailReminders: true } }),
    getActiveAnnouncementForUser(session.user.id),
    phoneVerifyMode(),
    getMeStatus(session.user.id),
    prisma.user.findUnique({ where: { email: OWNER_EMAIL }, select: { id: true } }),
    getSidebarCards(session.user.id, session.user.role ?? "STUDENT", session.user.role === "ADMIN" && isOwnerEmail(session.user.email)).catch(() => []),
    getDisplayPricingConfig(),
    getPersonalDiscount(session.user.id),
  ]);

  // Text confirmation is off by default. When the owner switches it on, an account made while it was on has to
  // finish confirming its number; older accounts are never blocked, they get a short popup (below) instead.
  if (verifyMode && user?.phoneRequired && !user.phoneVerifiedAt) redirect("/verify-phone");

  // A kid's profile (a child account the parent manages, entered from the parent's menu): say whose app this is and how to go back.
  const kidProfile = isManagedChildEmail(session.user.email) ? (await switchMenuFor(session.user.id)).kidProfile : null;

  const shouldShowTour = !user?.onboardingTourSeenAt;
  // The tour goes first: a brand-new account never gets the tour and the "what's new" popup stacked on top of each other.
  // Once per account for each new version, and not on top of the first-visit tour.
  const showWhatsNew = !shouldShowTour && user?.lastSeenPatchVersion !== LATEST_ENTRY.version;
  // Anyone with no number on file is asked (or no confirmed one, when text confirmation is on).
  const needsPhone = verifyMode ? !user?.phoneVerifiedAt : !user?.phone;
  const promptPhone = needsPhone && !shouldShowTour && !showWhatsNew && (await getBoolSetting("phone.promptExisting"));
  const promptSeconds = promptPhone ? await getNumberSetting("phone.promptSeconds") : 0;
  // Anyone who has not connected Discord is reminded (never over the tour or the "what's new" popup).
  // Whether it still applies (connected or not) is decided live in the browser, so the server only says it is switched on.
  const promptDiscord = !shouldShowTour && !showWhatsNew && (await getBoolSetting("discord.promptEnabled"));
  const discordPrompt = promptDiscord
    ? { seconds: await getNumberSetting("discord.promptSeconds"), repeatMinutes: await getNumberSetting("discord.promptRepeatMinutes") }
    : null;
  // The practice banner is a practice reminder: it needs the owner's "Practice reminders" switch (Settings > Reminders) on AND the
  // person's own "Practice and class reminders" switch (Settings > Notification settings) on.
  const promptPractice =
    !shouldShowTour &&
    !showWhatsNew &&
    practiceBannerAllowed({ ownerEnabled: await getBoolSetting("reminders.practiceEnabled"), prefs: { notifyEmailReminders: user?.notifyEmailReminders ?? false } });
  const practicePrompt = promptPractice
    ? { seconds: await getNumberSetting("practice.promptSeconds"), repeatMinutes: await getNumberSetting("practice.promptRepeatMinutes") }
    : null;
  const isAdmin = session.user.role === "ADMIN";
  const isOwner = isAdmin && isOwnerEmail(session.user.email);
  // The waiting counts beside the admin sections in the sidebar.
  const adminBadges = isAdmin ? await getAdminNavBadges().catch(() => ({})) : {};

  return (
    <OwnerStarProvider ownerId={owner?.id ?? null}>
    <MeStatusProvider initial={meStatus}>
    <PricingProvider pricing={pricing} personalDiscountPercent={personalDiscount.percent} scholarshipPercent={personalDiscount.scholarshipPercent}>
    <WhatsNewProvider entry={LATEST_ENTRY} showInitially={showWhatsNew}>
    <div data-surface="app" className="app-wallpaper pad-safe-x shell-lock fixed inset-0 flex bg-ground">
      {/* Plain ground, no photo or colored wallpaper behind the app (the owner's choice, 2026-10-29). */}
      {/* fixed inset-0, not a viewport-unit height: the shell is pinned to the
          visible viewport edges, so it can never be taller or shorter than
          what is on screen. Viewport units were the root cause of the strip
          under the dock: 100vh/100svh/100dvh each disagree with the visible
          area at some point while a phone browser's toolbar animates, and
          body (min-h-screen) then let the document scroll the shell out of
          frame. globals.css now also locks the document itself for any page
          containing [data-surface="app"], so nothing can pan sideways or
          vertically except <main>. */}
      {/* pt-16: TopBar is `position: fixed` now (see its own comment for
          why, it used to disappear behind whatever "on-screen stuff" the
          visitor was navigating back from, by direct instruction it's now
          pinned and un-hideable instead), so it no longer reserves its own
          64px here by sitting in flow. This padding reserves that same
          64px so AnnouncementBanner/main start right below it instead of
          rendering underneath it. */}
      {/* A plain solid pill, not a glass Button: the glass lens measures its button before it is shown and drew a blob (audit). */}
      {/* Keyboard: the first Tab lands here and jumps past the menu and the top bar into the page (audit, 2026-11-29). */}
      <a href="#app-scroll" className="sr-only rounded-full bg-signal text-small font-semibold text-signal-ink focus:not-sr-only focus:px-4! focus:py-2! focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-50">
        Skip to main content
      </a>
      {/* The sidebar comes before the page in the code, so Tab reaches the menu in the order it is drawn (it used to come after the
          whole page). It is fixed, so where it sits here does not move it on screen. */}
      <AppSidebar cards={sidebarCards} isAdmin={isAdmin} adminBadges={adminBadges} />
      <div className="app-shell-col shell-lock flex min-w-0 flex-1 flex-col md:pl-52">
        <TopBar isAdmin={isAdmin} isOwner={isOwner} alertCards={isAdmin ? sidebarCards : []} />
        {/* How far down the page you are, in place of a scrollbar (see .scroll-progress in globals.css). */}
        <div aria-hidden className="status-bar-fill" />
        <div aria-hidden className="scroll-progress scroll-progress-app" />
        {/* pb-48 on phones: the last content clears the floating dock and the two scroll buttons above it (audit G6). md:pb-8 from md
            up, where the dock is gone and the top bar holds the controls. overscroll-contain
            stops this scroll area's own momentum/rubber-banding from
            chaining up to the body once it hits the top/bottom, without
            it, an iOS overscroll bounce here could visibly tug at the fixed
            shell around it, the same "things move weird" complaint. lg:pr-16 keeps a lane on the right for the two floating scroll
            buttons, so they never sit over a card's figures (audit A5-12). */}
        <PullToRefreshMain className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain app-scroll-under-bar px-4 pb-48 md:px-6 md:pb-8 lg:pl-8 lg:pr-16">
          {/* The announcement and the open bill, in their own cards in the page (NoticesSlot.tsx), outside the loading gate so they stay
              while a page loads. Neither can be closed. On a computer they take a right column of their own beside the page
              (.page-frame in globals.css), so nothing moves down to make room for them. */}
          {kidProfile && <KidProfileBar childName={kidProfile.childName} parent={kidProfile.parent} />}
          <RememberThisAccount userId={session.user.id} sessionId={session.user.sid ?? null} />
          <div className="page-frame">
            <NoticesSlot>
              <AnnouncementBanner announcement={activeAnnouncement} />
              <BillBar />
            </NoticesSlot>
            <div className="page-body min-w-0">
              <NavPendingGate>{children}</NavPendingGate>
            </div>
          </div>
        </PullToRefreshMain>
      </div>
      <SwipeBack />
      <AutoRefresh />
      <PreloadPages isAdmin={isAdmin} />
      <Suspense fallback={null}>
        <ScrollAssist />
      </Suspense>
      <DeckStack />
      <div className="md:hidden">
        <AppDock isAdmin={isAdmin} badges={adminBadges} />
      </div>
      <CommandMenu isAdmin={isAdmin} isOwner={isOwner} />
            <Suspense fallback={null}>
        <OnboardingTour autoShow={shouldShowTour} />
      </Suspense>
      <AddToHomePrompt suppressed={shouldShowTour || showWhatsNew} />
      <TopBanners phone={promptPhone ? { seconds: promptSeconds, verifying: verifyMode } : null} discord={discordPrompt} practice={practicePrompt} />
    </div>
    </WhatsNewProvider>
    </PricingProvider>
    </MeStatusProvider>
    </OwnerStarProvider>
  );
}
