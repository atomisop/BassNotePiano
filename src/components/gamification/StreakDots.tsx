"use client";

import { motion } from "framer-motion";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * The last seven days, today on the right. A streak is information, not
 * something to tap, so it is ink and paper only (STEP 2C, rule 2): practiced
 * days are filled paper, today is ringed. Each day is labelled for screen
 * readers, since the letters alone (two S, two T) are ambiguous.
 */
export function StreakDots({ currentStreak }: { currentStreak: number }) {
  const filled = Math.min(currentStreak, 7);
  // Practice days are counted on the studio's (Eastern) calendar, so "today" is that day here too: the server and the browser
  // then draw the same seven letters wherever each of them is.
  const todayIndex = Math.max(0, DAY_NAMES.indexOf(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long" }).format(new Date())));
  const days = Array.from({ length: 7 }, (_, i) => {
    const dow = (todayIndex - (6 - i) + 7) % 7;
    return { letter: DAY_LETTERS[dow], name: DAY_NAMES[dow], isToday: i === 6, isFilled: i >= 7 - filled };
  });

  return (
    <ol className="mt-3 flex items-center justify-between gap-1.5" aria-label={`${currentStreak} day streak`}>
      {days.map((day, i) => {
        // Today's dot, once filled, pulses once so the moment the streak
        // extends reads as an event, not a silent color swap.
        const isMilestone = day.isToday && day.isFilled;
        return (
          <li key={i} className="relative flex h-8 w-8 items-center justify-center">
            {/* Hidden by CSS for reduced motion, never left out: the server cannot know the setting, and a pulse the browser drops while
                hydrating was a React #418 on Profile (P2). */}
            {isMilestone && (
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full bg-signal motion-reduce:hidden"
                initial={{ opacity: 0.5, scale: 1 }}
                animate={{ opacity: 0, scale: 1.7 }}
                transition={{ duration: 1, repeat: 2, repeatDelay: 0.3, ease: "easeOut" }}
              />
            )}
            <span
              role="img"
              aria-label={`${day.isToday ? "Today" : day.name}: ${day.isFilled ? "practiced" : "not practiced"}`}
              className={`relative flex h-8 w-8 items-center justify-center rounded-full text-small font-semibold ${
                day.isFilled
                  ? // A practiced day is the text colour (white on dark, black on light), the same as the Streak heatmap: orange is the next action,
                    // never a status (audit S5-14).
                    "bg-slate-50 text-slate-950"
                  : `border text-slate-500 ${day.isToday ? "border-slate-300" : "border-ink/10"}`
              }`}
            >
              <span aria-hidden>{day.letter}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
