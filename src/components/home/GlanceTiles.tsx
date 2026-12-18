import Link from "next/link";
import type { ReactNode } from "react";

type Glance = {
  href: string;
  label: string;
  icon: ReactNode;
  value: string;
  unit?: string;
  hint: string;
  alert?: boolean;
};

export function GlanceTiles({ items }: { items: Glance[] }) {
  return (
    <ul aria-label="Your activity" className="glance-tiles">
      {items.map(({ href, label, icon, value, unit, hint, alert }) => (
        <li key={label}>
          <Link href={href}>
            <span className="glance-label"><span aria-hidden>{icon}</span> {label}</span>
            <span className="glance-value">
              <strong className={alert ? "text-signal-fg" : undefined}>{value}</strong> {unit}
            </span>
            <span className="glance-detail">{hint}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
