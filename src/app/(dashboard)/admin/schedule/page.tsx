import Link from "next/link";
import { getUpcomingOccurrences } from "@/lib/classSchedule";
import { getAdminOccurrences } from "@/lib/classScheduleAdmin";
import { getAllClassSchedules, countUpcomingBookingsBySchedule, getWindowHolders } from "@/lib/classScheduleManage";
import { getWaitlistByWindow, setupLinkFor } from "@/lib/slotWaitlist";
import { TodayView } from "../today/_view";
import { editWeeklyWindowAction, moveWindowWithEveryoneAction, previewWindowMoveAction } from "./weeklyTimeActions";
import { AdminScheduleManager } from "@/components/admin/AdminScheduleManager";
import { AdminAttendanceRoster } from "@/components/admin/AdminAttendanceRoster";
import { currentTeacherCalendarVersion, teacherCalendarToken } from "@/lib/teacherCalendar";
import { rotateTeacherCalendarLinkAction } from "./actions";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { getServerAuthSession } from "@/lib/auth";
import { getAdminBookingRequests } from "@/lib/bookingRequests";
import { AdminBookingRequests } from "@/components/admin/AdminBookingRequests";
import { getBoolSetting } from "@/lib/siteSettings";
import {
  createClassScheduleAction,
  setClassScheduleActiveAction,
  markAttendanceAction,
  undoAttendanceAction,
  setClassInPersonAction,
  confirmBookingRequestAction,
  declineBookingRequestAction,
} from "./actions";
import { buttonVariants } from "@/components/ui/button";
import { AdminFilterTabs } from "@/components/admin/AdminFilterTabs";
import { CalendarCheck, CalendarClock, CalendarDays, CalendarPlus, ClipboardCheck, Inbox, Lock } from "@/components/ui/appIcons";
import { PersonLink } from "@/components/admin/PersonSheet";
import { getWeekClasses } from "@/lib/teachingToday";
import { weekOffset } from "@/lib/teachingDayRules";
import { AdminReservations } from "@/components/admin/AdminReservations";
import { AdminCloseDay } from "@/components/admin/AdminClassTools";
import { getReservableHours, listOwnerReservations } from "@/lib/ownerReservationsAdmin";

type ViewValue = "TODAY" | "WEEK" | "WINDOWS" | "REQUESTS" | "ATTENDANCE" | "RESERVED";

// Bookings and attendance used to be one combined view here (and, before
// that, their own top-level /admin/bookings tab), split into their own
// views now, by direct instruction: booking a student and marking
// attendance are two different everyday tasks that happened to share a
// page, not one task, and scrolling past a growing attendance history to
// reach the booking tool (or vice versa) got in the way of both.
const VIEWS: { label: string; value: ViewValue }[] = [
  { label: "Today", value: "TODAY" },
  { label: "Week", value: "WEEK" },
  { label: "Times", value: "WINDOWS" },
  { label: "Requests", value: "REQUESTS" },
  { label: "Attendance", value: "ATTENDANCE" },
  { label: "Reserved", value: "RESERVED" },
];

export const metadata = { title: "Admin: Schedule" };

export default async function AdminSchedulePage(props: { searchParams: Promise<{ view?: string; name?: string; email?: string; phone?: string; day?: string | string[]; week?: string }> }) {
  const searchParams = await props.searchParams;
  const requested = searchParams.view?.toUpperCase();
  const activeView = VIEWS.find((v) => v.value === requested)?.value ?? "WINDOWS";

  // The views are icons (2026-11-10, the owner), the chosen one with its name, so all five fit across a phone.
  const VIEW_ICONS: Record<ViewValue, React.ReactNode> = {
    TODAY: <CalendarCheck />,
    WEEK: <CalendarDays />,
    WINDOWS: <CalendarClock />,
    REQUESTS: <Inbox />,
    ATTENDANCE: <ClipboardCheck />,
    RESERVED: <Lock />,
  };
  const viewSwitcher = (
    <div className="md:mt-3">
      <AdminFilterTabs
        label="Schedule views"
        mobile="select"
        items={VIEWS.map((view) => ({
          label: view.label,
          icon: VIEW_ICONS[view.value],
          href: view.value === "WINDOWS" ? "/admin/schedule" : `/admin/schedule?view=${view.value}`,
          active: activeView === view.value,
        }))}
      />
    </div>
  );

  // Today (the teaching day, one tap from any other view) is a view of Schedule since 2026-11-10.
  if (activeView === "TODAY") {
    return (
      <div>
        {viewSwitcher}
        <TodayView searchParams={Promise.resolve(searchParams)} />
      </div>
    );
  }

  // The week at a glance (2026-12-31): seven days, every class a name that opens its sheet, every day a way into that day.
  if (activeView === "WEEK") {
    const offset = weekOffset(searchParams.week);
    const days = await getWeekClasses(offset);
    const total = days.reduce((n, d) => n + d.classes.length, 0);
    const time = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
    const step = buttonVariants({ variant: "secondary", size: "sm" });
    return (
      <div>
        <h1 className="admin-page-title text-hero">Class schedule</h1>

        {viewSwitcher}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-small text-slate-400">
            {days[0].label} to {days[6].label}: {total} {total === 1 ? "class" : "classes"}. Times are Eastern.
          </p>
          <nav aria-label="Week" className="flex gap-2">
            {offset > -8 && (
              <Link href={`/admin/schedule?view=WEEK&week=${offset - 1}`} className={step}>
                Earlier
              </Link>
            )}
            {offset !== 0 && (
              <Link href="/admin/schedule?view=WEEK" className={step}>
                This week
              </Link>
            )}
            {offset < 8 && (
              <Link href={`/admin/schedule?view=WEEK&week=${offset + 1}`} className={step}>
                Later
              </Link>
            )}
          </nav>
        </div>

        <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
          {days.map((d) => (
            <li key={d.key} className={`rounded-card p-4 ${d.isToday ? "clean-highlight" : "bg-neu-base"}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-body font-semibold text-slate-50">
                  {d.label}
                  {d.isToday && <span className="ml-2 text-small font-medium text-slate-300">Today</span>}
                </h2>
                <Link href={`/admin/schedule?view=TODAY&day=${d.key}`} className="tap inline-flex items-center text-small font-medium text-slate-300 underline-offset-4 hover:text-slate-50 hover:underline">
                  Open day
                </Link>
              </div>
              {d.classes.length === 0 ? (
                <p className="mt-2 text-small text-slate-500">No classes.</p>
              ) : (
                <ul className="mt-2 grid gap-1">
                  {d.classes.map((c) => (
                    <li key={c.bookingId} className="flex items-baseline gap-3">
                      <span className="w-18 shrink-0 text-small tabular-nums text-slate-400">{time(c.scheduledAt)}</span>
                      <PersonLink id={c.studentId} className="tap inline-flex min-w-0 items-center truncate text-body text-slate-50 hover:underline hover:underline-offset-4">
                        {c.name}
                      </PersonLink>
                      {c.attendance && <span className={`ml-auto shrink-0 text-small ${c.attendance === "NO_SHOW" ? "text-red-300" : "text-slate-400"}`}>{c.attendance === "PRESENT" ? "Came" : "Absent"}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (activeView === "REQUESTS") {
    const [groups, requestMode, session] = await Promise.all([getAdminBookingRequests(), getBoolSetting("booking.requestMode"), getServerAuthSession()]);
    return (
      <div>
        <h1 className="admin-page-title text-hero">Class schedule</h1>

        {viewSwitcher}

        <div className="mt-4">
          <AdminBookingRequests
            groups={groups.map((g) => ({
              key: g.key,
              scheduledAt: g.scheduledAt.toISOString(),
              label: g.label,
              alreadyBooked: g.alreadyBooked,
              requests: g.requests.map((r) => ({ id: r.id, studentId: r.studentId, studentName: r.studentName, email: r.email, createdAt: r.createdAt.toISOString() })),
            }))}
            requestMode={requestMode}
            showSettingsLink={isOwnerEmail(session?.user?.email)}
            onConfirm={confirmBookingRequestAction}
            onDecline={declineBookingRequestAction}
          />
        </div>
      </div>
    );
  }

  if (activeView === "RESERVED") {
    const [hours, reservations] = await Promise.all([getReservableHours(), listOwnerReservations()]);
    return (
      <div>
        <h1 className="admin-page-title text-hero">Class schedule</h1>

        {viewSwitcher}

        <div className="mt-4">
          {/* ?name=&email=&phone= (from People and elsewhere) fills in the customer, so keeping a time for them is one step. */}
          <AdminReservations
            hours={hours}
            reservations={reservations}
            initial={{ name: (searchParams.name ?? "").slice(0, 120), email: (searchParams.email ?? "").slice(0, 200), phone: (searchParams.phone ?? "").slice(0, 40) }}
          />
        </div>

        {/* Closing a day cancels (or moves) every class on it, so it sits quietly at the end, behind its own confirm, not above the list. */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-50/8 pt-4">
          <p className="text-small text-slate-500">A holiday or a sick day: close it, and every class that day is canceled or moved to another day.</p>
          <AdminCloseDay />
        </div>
      </div>
    );
  }

  if (activeView === "ATTENDANCE") {
    const occurrences = await getAdminOccurrences();

    return (
      <div>
        <h1 className="admin-page-title text-hero">Class schedule</h1>

        {viewSwitcher}

        <div className="mt-4">
          <AdminAttendanceRoster
            occurrences={occurrences.map((o) => ({
              scheduleId: o.scheduleId,
              label: o.label,
              dayOfWeek: o.dayOfWeek,
              occurrenceDateMs: o.occurrenceDate.getTime(),
              scheduledAt: o.scheduledAt.toISOString(),
              roster: o.roster,
            }))}
            onMarkAttendance={markAttendanceAction}
            onSetInPerson={setClassInPersonAction}
            onUndoAttendance={undoAttendanceAction}
          />
        </div>
      </div>
    );
  }

  const schedules = await getAllClassSchedules();
  const [upcomingCounts, holders, waiting] = await Promise.all([
    countUpcomingBookingsBySchedule(schedules.map((s) => s.id)),
    getWindowHolders(schedules.map((s) => s.id)),
    getWaitlistByWindow(schedules.map((s) => s.id)),
  ]);
  const viewer = await getServerAuthSession();
  const viewerIsOwner = Boolean(viewer?.user && isOwnerEmail(viewer.user.email));
  const calendarHost = (process.env.NEXTAUTH_URL ?? "").replace(/^https?:\/\//, "");
  const calendarLink = calendarHost ? `webcal://${calendarHost}/api/calendar/teacher?t=${teacherCalendarToken(await currentTeacherCalendarVersion())}` : null;

  return (
    <div>
      <h1 className="admin-page-title text-hero">Class schedule</h1>

      {viewSwitcher}

      <div className="mt-4">
        <AdminScheduleManager
          schedules={schedules.map((s) => ({
            id: s.id,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            durationMin: s.durationMin,
            creditCost: s.creditCost,
            label: s.label,
            seats: s.seats,
            active: s.active,
            upcomingBookings: upcomingCounts.get(s.id) ?? 0,
            holders: holders.get(s.id) ?? [],
            waiting: (waiting.get(s.id) ?? []).map((w) => ({ ...w, setupHref: setupLinkFor(w.userId, s.id, w.chunkIndex) })),
          }))}
          onCreate={createClassScheduleAction}
          onUpdate={editWeeklyWindowAction}
          onSetActive={setClassScheduleActiveAction}
          onPreviewMove={previewWindowMoveAction}
          onMoveEveryone={moveWindowWithEveryoneAction}
        />
      </div>

      {/* The calendar feed is a set-once tool, so it sits quietly under the times instead of above them. */}
      {calendarLink && (
        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-50/8 pt-4">
          <a href={calendarLink} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <CalendarPlus aria-hidden className="h-4 w-4" />
            Add my classes to my calendar
          </a>
          {viewerIsOwner && (
            <form action={rotateTeacherCalendarLinkAction}>
              <button type="submit" className={buttonVariants({ variant: "secondary", size: "sm", className: "text-slate-300" })}>
                New calendar link
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
