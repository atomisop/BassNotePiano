"use client";

import type { ScaleAccessState } from "@/lib/access";
import { cn } from "@/lib/utils";
import { Check, Lock, ArrowRight } from "@/components/ui/appIcons";
import { ScaleArt } from "./ScaleArt";
import { ScaleTrace } from "./ScaleTrace";
import { scaleState } from "./scaleStatusUi";

export interface ScaleCardGridProps {
  roadmap: ScaleAccessState[];
  currentSlug: string | null;
  onCardClick: (scale: ScaleAccessState) => void;
  phoneHiddenFrom?: number;
  artBase?: string | null;
}

export function ScaleCardGrid({ roadmap, currentSlug, onCardClick, phoneHiddenFrom, artBase }: ScaleCardGridProps) {
  return (
    <ol className="scale-grid">
      {roadmap.map((scale, index) => {
        const { slug, title, kinitName, formula, code } = scale.scaleGroup;
        const current = slug === currentSlug;
        const state = scaleState(scale, current);
        const done = [scale.moduleRead, scale.practiceCompleted, scale.quizPassed].filter(Boolean).length;
        return (
          <li key={slug} className={cn(phoneHiddenFrom !== undefined && index >= phoneHiddenFrom && "max-md:hidden")}>
            <button
              type="button"
              onClick={() => onCardClick(scale)}
              aria-current={current ? "step" : undefined}
              className="scale-tile"
            >
              <span className="scale-tag">{code}
                {!scale.canAccess ? <Lock aria-hidden /> : scale.status === "COMPLETED" ? <Check aria-hidden /> : <ArrowRight aria-hidden />}
              </span>
              <span className="scale-visual">
                {artBase && <ScaleArt src={`${artBase}/${slug}.jpg`} locked={!scale.canAccess} />}
                <ScaleTrace formula={formula} />
              </span>
              <span className="scale-title">{title}</span>
              {kinitName && kinitName !== title && <span className="text-small text-slate-400">{kinitName}</span>}
              <span className="scale-state">
                {state?.label ?? "Ready to start"}
                {scale.canAccess && scale.status !== "COMPLETED" && <span>{done}/3<span className="sr-only"> steps done</span></span>}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
