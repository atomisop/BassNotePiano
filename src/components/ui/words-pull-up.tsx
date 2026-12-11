"use client";

import { useRef } from "react";
import { motion, useInView } from "framer-motion";
import { EASE_IOS } from "@/lib/motionTokens";

interface WordsPullUpProps {
  text: string;
  className?: string;
  showAsterisk?: boolean;
  style?: React.CSSProperties;
  /** For a headline on the first screen: a CSS pull-up that is visible in the first HTML, before any script runs. */
  cssOnly?: boolean;
}

/** Headline that pulls up one word at a time the first time it scrolls into view. */
export const WordsPullUp = ({ text, className = "", showAsterisk = false, style, cssOnly = false }: WordsPullUpProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });
  const words = text.split(" ");

  if (cssOnly) {
    return (
      <div className={`inline-flex flex-wrap ${className}`} style={style}>
        {words.map((word, i) => (
          <span
            key={i}
            className="rise-in relative inline-block"
            style={{ marginRight: i === words.length - 1 ? 0 : "0.25em", ["--rise-delay" as string]: `${i * 0.08}s` }}
          >
            {word}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div ref={ref} className={`inline-flex flex-wrap ${className}`} style={style}>
      {words.map((word, i) => {
        const isLast = i === words.length - 1;
        return (
          <motion.span
            key={i}
            initial={{ y: 20, opacity: 0 }}
            animate={isInView ? { y: 0, opacity: 1 } : {}}
            transition={{ duration: 0.6, delay: i * 0.08, ease: EASE_IOS }}
            className="relative inline-block"
            style={{ marginRight: isLast ? 0 : "0.25em" }}
          >
            {word}
            {showAsterisk && isLast && <span className="absolute top-[0.65em] -right-[0.3em] text-[0.31em]">*</span>}
          </motion.span>
        );
      })}
    </div>
  );
};

interface Segment {
  text: string;
  className?: string;
}

interface WordsPullUpMultiStyleProps {
  segments: Segment[];
  className?: string;
  style?: React.CSSProperties;
}

/** Same pull-up, with a different class per segment (for a muted second half of a headline). */
export const WordsPullUpMultiStyle = ({ segments, className = "", style }: WordsPullUpMultiStyleProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });

  const words: { word: string; className?: string }[] = [];
  segments.forEach((seg) => {
    seg.text.split(" ").forEach((w) => {
      if (w) words.push({ word: w, className: seg.className });
    });
  });

  return (
    <div ref={ref} className={`inline-flex flex-wrap ${className}`} style={style}>
      {words.map((w, i) => (
        <motion.span
          key={i}
          initial={{ y: 20, opacity: 0 }}
          animate={isInView ? { y: 0, opacity: 1 } : {}}
          transition={{ duration: 0.6, delay: i * 0.08, ease: EASE_IOS }}
          className={`inline-block ${w.className ?? ""}`}
          style={{ marginRight: "0.25em" }}
        >
          {w.word}
        </motion.span>
      ))}
    </div>
  );
};
