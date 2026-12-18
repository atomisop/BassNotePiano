"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { NotifyToggle, useNotifyStudent } from "@/components/admin/NotifyToggle";
import { QuickMessageButton } from "@/components/admin/QuickMessageButton";
import { buttonVariants } from "@/components/ui/button";
import { CalendarPlus, Coins, CreditCard, ListChecks } from "@/components/ui/appIcons";
import { requestProfileJob } from "@/lib/profileJobs";

/**
 * The jobs done most from the student page, one tap away: drawn with the name and facts, before the sections below stream in (T12).
 * Add credits, Book a class and Money open their section (CustomerProfile takes the job, or keeps it until it has loaded); the Notify
 * switch is the page's one switch, shared with every action below through `useNotifyStudent("student-changes")`.
 */
export function StudentQuickActions({ userId, name, firstName, planMenu, assignmentHref }: { userId: string; name: string; firstName: string; planMenu?: ReactNode; assignmentHref?: string }) {
  const [notify, setNotify] = useNotifyStudent("student-changes");
  return (
    <div className="student-actions flex flex-wrap items-center gap-2" role="group" aria-label="Quick actions">
      <QuickMessageButton userId={userId} name={name} />
      {assignmentHref && (
        <Link href={assignmentHref} className={buttonVariants({ variant: "secondary", size: "sm" })}>
          <ListChecks aria-hidden className="h-4 w-4" />
          Assign work
        </Link>
      )}
      <button type="button" onClick={() => requestProfileJob("credits")} className={buttonVariants({ variant: "secondary", size: "sm" })}>
        <Coins aria-hidden className="h-4 w-4" />
        Add credits
      </button>
      <button type="button" onClick={() => requestProfileJob("book")} className={buttonVariants({ variant: "secondary", size: "sm" })}>
        <CalendarPlus aria-hidden className="h-4 w-4" />
        Book a class
      </button>
      {planMenu}
      <button type="button" onClick={() => requestProfileJob("money")} className={buttonVariants({ variant: "secondary", size: "sm" })}>
        <CreditCard aria-hidden className="h-4 w-4" />
        Money
      </button>
      <NotifyToggle on={notify} onChange={setNotify} label={`Notify ${firstName} about changes`} className="student-notify px-1 pt-1 sm:ml-auto sm:p-0" />
    </div>
  );
}
