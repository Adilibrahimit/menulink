"use client";

// Hero: real client menus on a 3D coverflow. Advances by itself while on screen, follows the
// pointer on desktop, and swipes on phones. Reduced motion: no auto-advance, no tilt, no float.
import { useEffect, useRef, useState } from "react";
import { CaretLeftIcon } from "@phosphor-icons/react/dist/ssr/CaretLeft";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr/CaretRight";
import { ArrowUpLeftIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpLeft";
import s from "./home.module.css";
import { menuHref } from "./contact";

// link: false for ordering menus, so a visitor's test order never reaches a real restaurant.
export type StageMenu = { slug: string; name: string; kind: string; img: string; link?: boolean };

export default function MenuStage({ menus }: { menus: StageMenu[] }) {
  const [active, setActive] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const n = menus.length;
  const go = (i: number) => setActive(((i % n) + n) % n);

  useEffect(() => {
    const stage = stageRef.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.3 });
    io.observe(stage);
    const t = setInterval(() => {
      if (visible && !paused.current && !document.hidden) setActive((a) => (a + 1) % n);
    }, 3400);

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
      clearInterval(t);
      cancelAnimationFrame(raf);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
    };
  }, [n]);

  // swipe: RTL, so a swipe to the left brings the next menu
  const startX = useRef<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { startX.current = e.touches[0].clientX; paused.current = true; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (startX.current == null) return;
    const dx = e.changedTouches[0].clientX - startX.current;
    if (Math.abs(dx) > 40) go(active + (dx < 0 ? 1 : -1));
    startX.current = null;
    paused.current = false;
  };

  const m = menus[active];
  return (
    <div
      className="min-w-0"
      onFocusCapture={() => (paused.current = true)}
      onBlurCapture={() => (paused.current = false)}
    >
      <div
        ref={stageRef}
        className={s.stage}
        onMouseEnter={() => (paused.current = true)}
        onMouseLeave={() => (paused.current = false)}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        aria-roledescription="carousel"
        aria-label="منيوهات حقيقية من عملائنا"
      >
        <div ref={ringRef} className={s.ring}>
          {menus.map((menu, i) => {
            let d = i - active;
            if (d > n / 2) d -= n;
            if (d < -n / 2) d += n;
            const ad = Math.abs(d);
            return (
              <figure
                key={menu.slug + i}
                className={s.card}
                data-off={ad > (n >= 5 ? 2 : 1)} // with 4 or fewer, show 3 so the stack stays balanced
                style={{ "--d": d, "--ad": ad } as React.CSSProperties}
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

      <div className="mt-2 flex items-center justify-between gap-3 rounded-full bg-surface-lowest border border-outline-variant ps-5 pe-2 py-2 max-w-md mx-auto">
        <div className="min-w-0" aria-live="polite">
          <p className="font-display font-extrabold text-on-surface truncate">{m.name}</p>
          <p className="text-xs text-on-surface-variant truncate">{m.kind}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {m.link !== false && (
            <a
              href={menuHref(m.slug)}
              target="_blank"
              rel="noopener"
              className={`${s.btn} h-10 px-4 rounded-full bg-secondary-container text-on-secondary-container text-sm font-bold`}
            >
              افتح المنيو <ArrowUpLeftIcon size={16} weight="bold" />
            </a>
          )}
          <button type="button" onClick={() => go(active - 1)} aria-label="المنيو السابق" className={`${s.btn} max-[359px]:hidden w-10 h-10 rounded-full hover:bg-surface-high text-on-surface`}>
            <CaretRightIcon size={18} weight="bold" />
          </button>
          <button type="button" onClick={() => go(active + 1)} aria-label="المنيو التالي" className={`${s.btn} max-[359px]:hidden w-10 h-10 rounded-full hover:bg-surface-high text-on-surface`}>
            <CaretLeftIcon size={18} weight="bold" />
          </button>
        </div>
      </div>
    </div>
  );
}
