"use client";

import { useEffect, useRef, useState } from "react";
import { liquidGlass } from "@/lib/liquidGlass";
import { cn } from "@/lib/utils";

/** The glass at the picture's rim: it bends the picture at the card's edge, with no colour fringe (chroma 0) and no blur or veil. */
const ART_GLASS = { scale: -44, chroma: 0, border: 0.1, blur: 0, saturate: 1, fallbackBlur: 0 } as const;

/**
 * A scale's picture behind its card. The pictures live in the public R2 bucket as scale-art/<scale slug>.jpg (upload them with
 * scripts/upload-scale-art.mjs). The picture is shown clear, with nothing laid over it (2026-11-29, the owner: "keep the pictures. Don't
 * put any cloudy, blurry stuff over them. Just make them glass that bend light without creating the refraction rainbow"): a glass layer
 * bends the picture at the card's rim like the dock does (the card blurs its own backdrop, so this layer's backdrop is the picture
 * alone), and the card's words carry their own shadow (`.scale-art-card` in globals.css) instead of a wash over the photo. A scale with
 * no picture yet simply shows the plain card. Locked scales get a gray, darker picture.
 */
export function ScaleArt({ src, locked }: { src: string; locked: boolean }) {
  const [state, setState] = useState<"loading" | "shown" | "missing">("loading");
  const img = useRef<HTMLImageElement>(null);
  const lens = useRef<HTMLSpanElement>(null);
  // A picture already in the browser cache can finish before React is listening: check once after mount.
  useEffect(() => {
    const el = img.current;
    if (el?.complete) setState(el.naturalWidth > 0 ? "shown" : "missing");
  }, [src]);
  useEffect(() => {
    const el = lens.current;
    if (state !== "shown" || !el) return;
    const root = document.documentElement;
    if (root.dataset.solidSurfaces === "on" || window.matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
    const handle = liquidGlass(el, ART_GLASS);
    return () => handle.destroy();
  }, [state]);
  if (state === "missing") return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]">
      {/* A plain img: the picture comes straight from R2 (already allowed by the security policy), already small. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onLoad={() => setState("shown")}
        onError={() => setState("missing")}
        className={cn(
          "h-full w-full object-cover transition-opacity duration-500",
          state === "shown" ? "opacity-100" : "opacity-0",
          locked && "brightness-[0.62] grayscale",
        )}
      />
      <span ref={lens} className="absolute inset-0 rounded-[inherit]" />
    </span>
  );
}
