import Link from "next/link";
import { ChevronRight } from "@/components/ui/appIcons";
import { formatEtShort } from "@/lib/classScheduleLabels";
import type { RecentPractice } from "@/lib/practiceHistory";

export function RecentWork({ items }: { items: RecentPractice[] }) {
  if (!items.length) return null;
  return (
    <section id="recent" aria-labelledby="recent-work" className="practice-history">
      <h2 id="recent-work">Play again</h2>
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <Link prefetch={false} href={item.href}>
              <span>
                <strong>{item.title}</strong>
                <small>{item.detail} · <time dateTime={item.when.toISOString()}>{formatEtShort(item.when, { weekday: false })}</time></small>
              </span>
              {item.accuracy != null && (
                <span className="history-score">
                  <strong><span className="sr-only">Accuracy </span>{item.accuracy}%</strong>
                  {item.previous != null && <small>Last time {item.previous}%</small>}
                </span>
              )}
              <ChevronRight size={16} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
