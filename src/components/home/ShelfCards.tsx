import Link from "next/link";
import { Check, Lock } from "@/components/ui/appIcons";
import { ScaleTrace } from "@/components/progression/ScaleTrace";
import type { HomeData } from "@/lib/homeData";

export function PathCard({ formula, code, title, done, open, current, slug }: HomeData["path"][number]) {
  return (
    <Link
      href={open ? `/scales/${slug}` : "/roadmap"}
      aria-current={current && open ? "step" : undefined}
      className="scale-tile scale-small"
    >
      <span className="scale-tag">
        {code}
        {done ? <Check aria-hidden /> : !open ? <Lock aria-hidden /> : current ? <span>Current</span> : null}
      </span>
      <ScaleTrace formula={formula} />
      <span className="scale-title">{title}</span>
      {!open && <span className="sr-only">Locked. View your roadmap.</span>}
      {done && <span className="sr-only">Completed</span>}
    </Link>
  );
}
