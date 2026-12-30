"use client";

import { useEffect, useRef } from "react";

/**
 * The dock's liquid selector (2026-12-30, the owner: "being sucked out and then being on the app. Like a fluid"). The highlight behind
 * the current tab is a drop: on a tap its head runs to the new tab on a stiff spring, the rest follows on a softer one, and an SVG
 * "goo" filter (a blur with the alpha pushed back to a hard edge) joins them, so the drop stretches into a neck, lets go, sheds a
 * couple of droplets and pools again where it lands. Only transforms and sizes of five small elements move, and only while a tab is
 * changing; reduced motion jumps straight to the new tab. `watch` is whatever names the current tab, so a change starts the move.
 */
export function DockLiquid({ watch }: { watch: string }) {
  const layer = useRef<HTMLSpanElement>(null);
  const head = useRef<HTMLElement>(null);
  const tail = useRef<HTMLElement>(null);
  const drops = useRef<(HTMLElement | null)[]>([]);
  const state = useRef({
    ready: false, raf: 0, last: 0, lagUntil: 0, split: false,
    t: { x: 0, y: 0, w: 0, h: 0 },
    a: { x: 0, v: 0 }, b: { x: 0, v: 0 }, squash: { s: 1, v: 0 },
    sats: [] as { x: number; y: number; vx: number; vy: number; r: number; k: number }[],
  });

  useEffect(() => {
    const nav = layer.current?.parentElement;
    if (!nav) return;
    const s = state.current;
    const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

    const draw = () => {
      const { t } = s;
      const sep = Math.abs(s.a.x - s.b.x);
      const thin = Math.min(sep / (t.w || 1), 1);
      const place = (el: HTMLElement | null, x: number, w: number, h: number) => {
        if (!el) return;
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        el.style.transform = `translate(${x - w / 2}px, ${t.y - h / 2}px) scaleY(${s.squash.s})`;
      };
      place(head.current, s.a.x, t.w * (1 - 0.1 * thin), t.h * (1 - 0.1 * thin));
      place(tail.current, s.b.x, t.w * (1 - 0.45 * thin), t.h * (1 - 0.5 * thin));
      drops.current.forEach((el, i) => {
        if (!el) return;
        const d = s.sats[i];
        el.style.width = el.style.height = d ? `${d.r * 2}px` : "0px";
        if (d) el.style.transform = `translate(${d.x - d.r}px, ${d.y - d.r}px)`;
      });
    };

    const tick = (now: number) => {
      const dt = Math.min((now - s.last) / 1000, 1 / 30);
      s.last = now;
      const { t } = s;
      let still = true;
      // The head leads on a stiff spring; the tail waits a moment, then follows on a soft one.
      [s.a, s.b].forEach((body, i) => {
        const lead = i === 0;
        const hold = !lead && now < s.lagUntil ? 0.08 : 1;
        body.v += ((lead ? 210 : 72) * (t.x - body.x) - (lead ? 25 : 13) * body.v) * dt * hold;
        body.x += body.v * dt;
        if (Math.abs(t.x - body.x) > 0.3 || Math.abs(body.v) > 3) still = false;
      });
      // The drop flattens a little while it runs and springs back as it lands.
      const want = 1 - 0.18 * Math.min(Math.abs(s.a.v) / 1500, 1);
      s.squash.v += (280 * (want - s.squash.s) - 9 * s.squash.v) * dt;
      s.squash.s += s.squash.v * dt;
      if (Math.abs(s.squash.s - 1) > 0.002 || Math.abs(s.squash.v) > 0.02) still = false;
      // The neck breaks once: a few droplets are left between the two halves and pulled in after them.
      const sep = Math.abs(s.a.x - s.b.x);
      if (!s.split && sep > t.w * 0.9) {
        s.split = true;
        [0.35, 0.6].forEach((at) => s.sats.push({ x: s.b.x + (s.a.x - s.b.x) * at, y: t.y + (Math.random() - 0.5) * 8, vx: (s.a.v + s.b.v) * 0.4, vy: (Math.random() - 0.5) * 50, r: 4 + Math.random() * 3, k: 80 + Math.random() * 80 }));
      }
      s.sats = s.sats.filter((d) => {
        d.vx += (d.k * (t.x - d.x) - 9 * d.vx) * dt;
        d.vy += (d.k * (t.y - d.y) - 9 * d.vy) * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.r -= dt * 2.5;
        return d.r > 1 && Math.abs(t.x - d.x) > 4;
      });
      if (s.sats.length) still = false;
      draw();
      s.raf = still ? 0 : requestAnimationFrame(tick);
    };

    const measure = () => {
      const current = nav.querySelector<HTMLElement>(':scope > [aria-current], :scope > [aria-expanded="true"]');
      if (!current || !layer.current) {
        nav.removeAttribute("data-liquid");
        return;
      }
      nav.setAttribute("data-liquid", "");
      const t = { x: current.offsetLeft + current.offsetWidth / 2, y: current.offsetTop + current.offsetHeight / 2, w: current.offsetWidth, h: current.offsetHeight };
      const moved = Math.abs(t.x - s.t.x) > 0.5;
      s.t = t;
      if (!s.ready || reduce()) {
        s.ready = true;
        s.a.x = s.b.x = t.x;
        s.a.v = s.b.v = 0;
        s.squash = { s: 1, v: 0 };
        s.sats = [];
        draw();
        return;
      }
      if (moved) {
        s.split = false;
        s.lagUntil = performance.now() + 70;
      }
      if (!s.raf) {
        s.last = performance.now();
        s.raf = requestAnimationFrame(tick);
      }
    };

    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(nav);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, [watch]);

  return (
    <span ref={layer} aria-hidden className="tab-liquid">
      <svg width="0" height="0" aria-hidden>
        <filter id="tab-goo" x="-5%" y="-30%" width="110%" height="160%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
          <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
        </filter>
      </svg>
      <span className="tab-liquid-drops">
        <i ref={head} />
        <i ref={tail} />
        {[0, 1].map((i) => (
          <i key={i} ref={(el) => { drops.current[i] = el; }} />
        ))}
      </span>
    </span>
  );
}
