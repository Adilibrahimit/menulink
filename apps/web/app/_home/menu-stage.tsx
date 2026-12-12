"use client";

// Hero: real client menus on a 3D coverflow. Advances by itself while on screen (with a pause button),
// follows the pointer on desktop, and swipes on phones. Reduced motion: no auto-advance, no tilt, no float.
import { useEffect, useRef, useState } from "react";
import { CaretLeftIcon } from "@phosphor-icons/react/dist/ssr/CaretLeft";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr/CaretRight";
import { ArrowUpLeftIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpLeft";
import { PauseIcon } from "@phosphor-icons/react/dist/ssr/Pause";
import { PlayIcon } from "@phosphor-icons/react/dist/ssr/Play";
import s from "./home.module.css";
import { menuHref } from "./contact";

// link: false for ordering menus, so a visitor's test order never reaches a real restaurant.
export type StageMenu = { slug: string; name: string; kind: string; img: string; link?: boolean };

const STEP_MS = 3400;

export default function MenuStage({ menus }: { menus: StageMenu[] }) {
  const n = menus.length;
  const [active, setActive] = useState(0);
  const [stopped, setStopped] = useState(false); // the visitor pressed pause
  const [announce, setAnnounce] = useState(false); // live region only after the visitor navigates
  const [reduced, setReduced] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  // three independent pause sources, so ending one (e.g. a blur) never cancels another (e.g. hover)
  const hover = useRef(false); // mouse over the stage
  const kbFocus = useRef(false); // keyboard is being used inside the stage controls
  const touching = useRef(false); // a finger is on the stage
  const visible = useRef(false); // stage on screen
  const lastChange = useRef(0); // every change (manual or auto) gets a full STEP_MS before the next
  const prevD = useRef<number[]>([]);

  const go = (i: number) => {
    lastChange.current = performance.now();
    setAnnounce(true);
    setActive(((i % n) + n) % n);
  };
  // any pause ending (hover out, blur, play) restarts the full wait, so the menu never swaps under the cursor
  const restart = () => { lastChange.current = performance.now(); };

  useEffect(() => {
    const stage = stageRef.current!;
    lastChange.current = performance.now();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setReduced(true); return; }
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; }, { threshold: 0.3 });
    io.observe(stage);

    // pointer tilt, desktop only
    const fine = matchMedia("(pointer: fine)").matches;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (!fine) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = stage.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        ringRef.current?.style.setProperty("--ry", `${x * 14}deg`);
        ringRef.current?.style.setProperty("--rx", `${-y * 10}deg`);
      });
    };
    const onLeave = () => {
      ringRef.current?.style.setProperty("--ry", "0deg");
      ringRef.current?.style.setProperty("--rx", "0deg");
    };
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  // auto-advance: a light poll so a swipe or click always restarts the full wait
  useEffect(() => {
    if (reduced || stopped) return;
    const t = setInterval(() => {
      if (!visible.current || hover.current || kbFocus.current || touching.current || document.hidden) return;
      if (performance.now() - lastChange.current < STEP_MS) return;
      lastChange.current = performance.now();
      setAnnounce(false);
      setActive((a) => (a + 1) % n);
    }, 250);
    return () => clearInterval(t);
  }, [reduced, stopped, n]);

  // swipe: the next menu sits on the LEFT (RTL), so a swipe to the right brings it in.
  // Mostly-vertical drags are page scrolls, not swipes.
  const start = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    touching.current = true;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!start.current) return;
    const dx = e.changedTouches[0].clientX - start.current.x;
    const dy = e.changedTouches[0].clientY - start.current.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(active + (dx > 0 ? 1 : -1));
    start.current = null;
    touching.current = false;
    restart();
  };
  // a cancelled touch (long-press menu, browser gesture) must not leave the stage frozen
  const onTouchCancel = () => { start.current = null; touching.current = false; restart(); };

  // offsets folded into [-n/2, n/2): only the hidden card ever wraps around
  const offsets = menus.map((_, i) => {
    let d = i - active;
    if (d >= n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  });
  useEffect(() => { prevD.current = offsets; });

  const m = menus[active];
  return (
    <div
      className="min-w-0"
      onFocusCapture={(e) => { if ((e.target as HTMLElement).matches(":focus-visible")) kbFocus.current = true; }}
      onKeyDownCapture={(e) => { /* a bare modifier (Ctrl+C, zoom) is not navigation */ if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) kbFocus.current = true; }}
      onBlurCapture={() => { kbFocus.current = false; restart(); }}
    >
      <div
        ref={stageRef}
        className={s.stage}
        role="region"
        aria-roledescription="carousel"
        aria-label="منيوهات حقيقية من عملائنا"
        onPointerEnter={(e) => { if (e.pointerType === "mouse") hover.current = true; }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") { hover.current = false; restart(); } }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
      >
        <div ref={ringRef} className={s.ring}>
          {menus.map((menu, i) => {
            const d = offsets[i];
            const ad = Math.abs(d);
            const prev = prevD.current[i];
            const jump = prev !== undefined && Math.abs(d - prev) > 1; // wrapping card: never flies across
            const landsVisible = ad <= (n >= 5 ? 2 : 1); // a wrapping card fades in where it lands, or vanishes at once when it leaves
            return (
              <figure
                key={menu.slug + i}
                className={s.card}
                data-off={ad > (n >= 5 ? 2 : 1)} // with 4 or fewer, show 3 so the stack stays balanced
                style={{ "--d": d, "--ad": ad, ...(jump ? { transition: landsVisible ? "opacity 500ms" : "none" } : {}) } as React.CSSProperties}
                onClick={() => go(i)}
                aria-hidden={d !== 0}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={menu.img} alt={d === 0 ? `منيو ${menu.name}` : ""} width={720} height={1558} decoding="async" loading={i < 2 ? "eager" : "lazy"} />
              </figure>
            );
          })}
        </div>
        <div className={s.floor} aria-hidden />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 rounded-full bg-surface-lowest border border-outline-variant ps-5 pe-2 py-2 max-w-md mx-auto">
        <div className="min-w-0" aria-live={announce ? "polite" : "off"}>
          <p className="font-display font-extrabold text-on-surface truncate">{m.name}</p>
          <p className="text-xs text-on-surface-variant truncate">{m.kind}</p>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {m.link !== false && (
            <a
              href={menuHref(m.slug)}
              target="_blank"
              rel="noopener"
              aria-label={`افتح المنيو: ${m.name}`}
              className={`${s.btn} h-10 min-w-10 px-3 rounded-full bg-secondary-container text-on-secondary-container text-sm font-bold`}
            >
              <span className="max-[399px]:sr-only">افتح المنيو</span> <ArrowUpLeftIcon size={16} weight="bold" />
            </a>
          )}
          {!reduced && (
            <button type="button" onClick={() => { setStopped((v) => !v); kbFocus.current = false; /* an explicit play overrides the focus pause */ restart(); }} aria-pressed={stopped} aria-label="إيقاف التبديل التلقائي" className={`${s.btn} w-10 h-10 rounded-full hover:bg-surface-high text-on-surface-variant`}>
              {stopped ? <PlayIcon size={16} weight="fill" /> : <PauseIcon size={16} weight="fill" />}
            </button>
          )}
          <button type="button" onClick={() => go(active - 1)} aria-label="المنيو السابق" className={`${s.btn} w-10 h-10 rounded-full hover:bg-surface-high text-on-surface`}>
            <CaretRightIcon size={18} weight="bold" />
          </button>
          <button type="button" onClick={() => go(active + 1)} aria-label="المنيو التالي" className={`${s.btn} w-10 h-10 rounded-full hover:bg-surface-high text-on-surface`}>
            <CaretLeftIcon size={18} weight="bold" />
          </button>
        </div>
      </div>
    </div>
  );
}
