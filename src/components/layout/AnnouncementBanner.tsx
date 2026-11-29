"use client";

import { motion, AnimatePresence } from "framer-motion";
import type { ActiveAnnouncement } from "@/lib/announcements";
import { SPRING } from "@/lib/motionTokens";
import { Megaphone } from "@/components/ui/appIcons";

/**
 * The studio's announcement, a glass card floating at the top right of the app (under the top bar on a phone) with the page scrolling
 * behind it (`.floating-notices` in globals.css). It stays until the studio ends the announcement; nobody can close or swipe it away
 * (2026-11-29, owner). The bell entry the same announcement creates keeps its own read state.
 */
export function AnnouncementBanner({ announcement }: { announcement: ActiveAnnouncement | null }) {
  // It cannot be closed or swiped away any more (2026-11-29, owner): it floats at the top right until the studio ends it.
  if (!announcement) return null;
  return (
    <AnimatePresence>
      <motion.div
        key={announcement.id}
        initial={{ opacity: 0, y: -16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -16, scale: 0.97 }}
        transition={SPRING.snappy}
        role="status"
        className="announcement-banner glass-surface-elevated flex shrink-0 items-start gap-3 p-4"
      >
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-50/15 text-slate-50">
          <Megaphone className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-small font-medium text-slate-100">{announcement.title}</p>
          <p className="mt-0.5 text-small text-slate-400">{announcement.body}</p>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
