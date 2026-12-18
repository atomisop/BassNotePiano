"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { PillCTA } from "@/components/ui/pill-cta";
import { useSessionHint } from "./SessionHint";
import { ChevronRight, Pause, Play } from "@/components/ui/appIcons";
import { heroVideoAllowed } from "@/lib/heroVideo";

// The original 4K file, served from R2 (the same object storage the app uses for lesson files and avatars, see lib/storage.ts).
// A smaller re-encode served from the site (2026-10-31) looked visibly softer, so the owner chose the original back (2026-11-01), and
// on every screen, phones and tablets included (2026-11-03, after a phone-only 720p copy had been added). It is HEVC (10-bit), which
// Firefox and many Windows and Android browsers cannot play, so those fall back to the 1080p H.264 copy. The still is from the same film at 7.39s.
// It stays visible when the visitor chooses less motion.
const HERO_VIDEO_4K = "https://pub-0fe2f6dde02a45099c1719d7c4e554b5.r2.dev/marketing/1788454184967-hero-piano.mp4";
const HERO_VIDEO_1080 = "/marketing/hero-piano-1080.mp4";
const HERO_POSTER = "/marketing/studio-still.webp";

/**
 * Keeps the background loop playing. autoPlay alone leaves it stopped on phones
 * in a few ordinary cases: iOS Low Power Mode and data-saver modes refuse to
 * autoplay until the person touches the page, and Safari pauses it when you
 * switch apps or tabs and does not always resume it. This asks it to play again
 * on load, when the tab becomes visible, and on the first touch, click, key
 * press or scroll, and quietly gives up if the browser still says no. Scrolled off screen, it is paused (a 4K
 * decode running under the rest of the page costs battery and frames) and plays again when it comes back.
 */
function useKeepPlaying(ref: React.RefObject<HTMLVideoElement | null>, enabled: boolean) {
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (!enabled) {
      video.pause();
      return;
    }
    // A small strip of film sits under the sticky header at #try-it.
    // Stop decoding when that is all the student could see.
    const visibleFraction = 0.15;
    let onScreen = false;
    const tryPlay = () => {
      if (onScreen && video.paused && document.visibilityState === "visible") void video.play().catch(() => {});
    };
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting && entry.intersectionRatio >= visibleFraction;
      if (onScreen) tryPlay();
      else video.pause();
    }, { threshold: visibleFraction });
    seen.observe(video);
    const onVisible = () => {
      if (document.hidden) video.pause();
      else tryPlay();
    };
    const gestures = ["touchstart", "pointerdown", "keydown", "scroll"] as const;
    const onGesture = () => tryPlay();
    video.addEventListener("pause", onGesture);
    video.addEventListener("stalled", onGesture);
    document.addEventListener("visibilitychange", onVisible);
    gestures.forEach((g) => window.addEventListener(g, onGesture, { passive: true }));
    return () => {
      seen.disconnect();
      video.removeEventListener("pause", onGesture);
      video.removeEventListener("stalled", onGesture);
      document.removeEventListener("visibilitychange", onVisible);
      gestures.forEach((g) => window.removeEventListener(g, onGesture));
    };
  }, [ref, enabled]);
}

type NetworkInfo = { saveData?: boolean; effectiveType?: string };

export function Hero() {
  const { data: session, status } = useSession();
  const signedIn = useSessionHint();
  const isLoggedIn = status === "loading" ? signedIn : Boolean(session?.user);
  const videoRef = useRef<HTMLVideoElement>(null);
  // The video plays right away. Only people who ask for less motion, have data saver on, or are
  // on a slow connection get it paused on its first frame instead of looping.
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [override, setOverride] = useState<boolean | null>(null);
  const playing = override ?? motionAllowed;
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: NetworkInfo }).connection;
    setMotionAllowed(
      heroVideoAllowed({
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        saveData: Boolean(connection?.saveData),
        effectiveType: connection?.effectiveType ?? null,
      }),
    );
  }, []);
  useKeepPlaying(videoRef, playing);

  return (
    <section className="studio-film h-[100svh] min-h-[34rem] w-full" aria-labelledby="studio-title">
      <div className="relative h-full w-full overflow-hidden bg-black">
        {/* pointer-events-none: pure background, so a phone never offers its own tap-to-play glyph over the copy. */}
        <video
          ref={videoRef}
          aria-hidden
          autoPlay={playing}
          disablePictureInPicture
          loop
          muted
          playsInline
          preload={playing ? "metadata" : "none"}
          poster={HERO_POSTER}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        >
          <source src={HERO_VIDEO_4K} type='video/mp4; codecs="hvc1.2.4.L150.B0"' />
          <source src={HERO_VIDEO_1080} type="video/mp4" />
        </video>

        <div aria-hidden className="noise-overlay pointer-events-none absolute inset-0 opacity-[0.7] mix-blend-overlay" />
        <div aria-hidden className="studio-shade" />
        <div className="studio-opening site-frame">
          <h1 id="studio-title" className="rise-in">
            Ethiopian music,{" "}<span>taught live.</span>
          </h1>
          <p className="rise-in" style={{ ["--rise-delay" as string]: ".12s" }}>
            Start with five notes of Tizita Major on piano, guitar or bass.
          </p>
          <div className="studio-actions rise-in" style={{ ["--rise-delay" as string]: ".2s" }}>
            <PillCTA href={isLoggedIn ? "/dashboard" : "#try-it"}>{isLoggedIn ? "Go to Home" : "Try a lesson"}</PillCTA>
            <Link href={isLoggedIn ? "#try-it" : "/pricing"} className="tap group">
              {isLoggedIn ? "Try a lesson" : "See pricing"}
              <ChevronRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
        <button
          type="button"
          aria-label={playing ? "Pause video" : "Play video"}
          onClick={() => setOverride(!playing)}
          className="film-control"
        >
          {playing ? <Pause aria-hidden size={17} weight="fill" /> : <Play aria-hidden size={17} weight="fill" />}
        </button>
      </div>
    </section>
  );
}
