import type { ReactNode } from "react";

interface Props {
  startsAt?: string;
  day: string;
  time?: string;
  endTime?: string;
  live?: boolean;
  meta?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function NextClassBand({ day, time, endTime, live, meta, children, className = "", startsAt }: Props) {
  return (
    <section className={`lesson-next ${className}`} aria-label={live ? "Current class" : "Next class"}>
      <div className="min-w-0">
        {startsAt && <p className="session-kicker">{live ? "In progress" : "Next class"}</p>}
        <h2>{day}</h2>
        {time && (
          <time dateTime={startsAt}>
            {time.replace(/ ET$/, "")}{endTime && ` – ${endTime.replace(/ ET$/, "")}`} ET
          </time>
        )}
        {meta}
      </div>
      {children && <div className="lesson-next-actions">{children}</div>}
    </section>
  );
}
