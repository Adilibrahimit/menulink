"use client";

// Optional parts of the garden-editorial menu, switched on per tenant by `theme.qm` (lib/themes.ts):
// a colour/font skin, a video hero, the kitchen-clip reel and the folded "more" nutrition list.
// First used by Inhale (shisha lounge + café, Olaya). Tenants without `theme.qm` render none of this.
//
// The reel is the qr-menu skill's reel (MKT-052) as React: every clip plays and loops together, a touch or
// swipe only delays the next advance, clips pause only off-screen / hidden tab / pause button / reduced
// motion, and a 250 ms watchdog restarts clips the browser paused. One change from the template, from the
// Inhale owner's review: the strip stays on a clip until that clip ends (the template moves on every 4 s),
// and a clip restarts when its slide comes up.

import { useEffect, useRef, useState } from "react";
import SarSymbol from "./sar-symbol";
import type { PublicNutrition } from "./types";

type Lang = "ar" | "en";

const X = {
  ar: {
    menu: "المنيو", prices: "الأسعار بالريال السعودي", pauseFilm: "إيقاف الفيديو", playFilm: "تشغيل الفيديو",
    kitchen: "من مطبخنا", pause: "إيقاف", play: "تشغيل", slide: "شريحة", carousel: "عرض متتابع",
    of: (a: number, b: number) => `${a} من ${b}`, details: "تفاصيل", goto: "انتقل إلى القسم",
    more: "المزيد من المعلومات",
    facts: { carbs: "كربوهيدرات", fat: "دهون", sodium: "صوديوم", caffeine: "كافيين", burn: "مدة حرق السعرات" } as Record<string, string>,
    units: { g: "غ", mg: "ملغ", h: "ساعة", min: "دقيقة", none: "بدون" } as Record<string, string>,
  },
  en: {
    menu: "Menu", prices: "Prices in Saudi riyals", pauseFilm: "Pause the video", playFilm: "Play the video",
    kitchen: "From our kitchen", pause: "Pause", play: "Play", slide: "slide", carousel: "carousel",
    of: (a: number, b: number) => `${a} of ${b}`, details: "Details:", goto: "go to the section",
    more: "More information",
    facts: { carbs: "Carbs", fat: "Fat", sodium: "Sodium", caffeine: "Caffeine", burn: "Time to burn" } as Record<string, string>,
    units: { g: "g", mg: "mg", h: "h", min: "min", none: "None" } as Record<string, string>,
  },
};

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- video hero: poster first; the film loads only when visible, never under reduced motion or data saver ---------- */
export function QmHero({ assets, tagline, lang }: { assets: string; tagline: string; lang: Lang }) {
  const t = X[lang];
  const vRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"poster" | "playing" | "paused">("poster");
  const userPaused = useRef(false);
  const playRef = useRef<() => void>(() => {});

  useEffect(() => {
    const v = vRef.current;
    if (!v || !("IntersectionObserver" in window) || reduced()) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let loaded = false, inView = false;
    const play = () => {
      if (userPaused.current || !inView || document.hidden) return;
      if (!loaded) { v.src = `${assets}/hero.mp4`; loaded = true; }
      v.play().catch(() => { /* autoplay refused (e.g. Low Power Mode): the poster stays */ });
    };
    playRef.current = play;
    const onPlaying = () => setState((s) => (s === "paused" ? s : "playing"));
    v.addEventListener("playing", onPlaying);
    const io = new IntersectionObserver((es) => { inView = es[0].isIntersecting; if (inView) play(); else v.pause(); }, { threshold: 0.05 });
    io.observe(v);
    const onVis = () => { if (document.hidden) v.pause(); else play(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { io.disconnect(); v.removeEventListener("playing", onPlaying); document.removeEventListener("visibilitychange", onVis); };
  }, [assets]);

  const toggle = () => {
    userPaused.current = !userPaused.current;
    setState(userPaused.current ? "paused" : "playing");
    if (userPaused.current) vRef.current?.pause(); else playRef.current();
  };

  return (
    <section className="qm-head qm-hero" aria-labelledby="qm-h">
      {/* the dish photos come from the storage host: open that connection while the hero paints */}
      {process.env.NEXT_PUBLIC_SUPABASE_URL && <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="" />}
      <div className="qm-hero__film">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="qm-hero__poster" src={`${assets}/hero-poster.jpg`} width={720} height={1280} alt="" fetchPriority="high" decoding="async" />
        <video ref={vRef} className={`qm-hero__video${state === "poster" ? "" : " is-on"}`} muted loop playsInline preload="none" width={720} height={1280} aria-hidden="true" tabIndex={-1} />
        {state !== "poster" && (
          <button type="button" className="qm-ibtn qm-hero__toggle" aria-pressed={state === "paused"} aria-label={state === "paused" ? t.playFilm : t.pauseFilm} onClick={toggle}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              {state === "paused" ? <path d="M8 5.5v13l10.5-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
            </svg>
          </button>
        )}
      </div>
      <div className="qm-hero__lock">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="qm-head__tile"><img src={`${assets}/logo-word.png`} width={640} height={229} alt="Inhale" /></div>
        <h1 id="qm-h">{t.menu}</h1>
        <p className="qm-hero__latin" lang="en" dir="ltr" data-rv>{tagline}</p>
        <p className="qm-head__line">{t.prices}</p>
      </div>
    </section>
  );
}

/* ---------- kitchen-clip reel ---------- */
export type QmClip = {
  clip: string;                 // file name under <assets>/reel/, without extension
  name: string;                 // caption in the current language
  price: number | null;         // shown only when the clip is one exact dish
  dish: boolean;                // true → opens that dish, false → scrolls to a section
  go: (from: HTMLElement) => void;
};

export function QmReel({ assets, clips, lang, blocked }: { assets: string; clips: QmClip[]; lang: Lang; blocked: boolean }) {
  const t = X[lang];
  const trackRef = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const ctl = useRef<{ toggle: () => void; realign: () => void }>({ toggle: () => {}, realign: () => {} });

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.children) as HTMLElement[];
    const vids = cards.map((c) => c.querySelector("video") as HTMLVideoElement);
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let act = 0, inView = false, userPaused = rm.matches, holdUntil = 0, nextAt = 0, armed = -1, touching = 0, retryAt = 0;
    /* first visit: six clips starting together share the connection and the one on screen waits. Start the visible
       clip and its neighbour first; the rest start once the visible one can play through (or after 5 s). */
    let warm = false, firstOn = 0;
    setPaused(userPaused);

    const isRtl = () => getComputedStyle(track).direction === "rtl";
    const startEdge = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return isRtl() ? r.right : r.left; };
    const origin = () => {
      const pad = parseFloat(getComputedStyle(track).paddingInlineStart) || 0;
      return startEdge(track) + (isRtl() ? -pad : pad);
    };
    const computeActive = () => {
      const o = origin();
      let best = 0, bd = Infinity;
      cards.forEach((c, i) => { const d = Math.abs(startEdge(c) - o); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    const canPlay = () => inView && !userPaused && !document.hidden;
    const arm = (i: number) => {
      if (i === armed) return;
      cards.forEach((c) => c.classList.remove("is-timing"));
      armed = i;
      if (i >= 0) { void cards[i].offsetWidth; cards[i].classList.add("is-timing"); }
    };
    const goTo = (i: number, smooth = true) => {
      track.scrollBy({ left: startEdge(cards[i]) - origin(), behavior: smooth && !rm.matches ? "smooth" : "auto" });
    };
    const restart = (i: number) => { try { vids[i].currentTime = 0; } catch { /* not seekable yet */ } };
    const known = (v: HTMLVideoElement) => v.duration > 0 && isFinite(v.duration);
    /* how long the active slide stays: until its clip ends (8 s while the clip's length is unknown). The advance
       itself follows the clip's real position (see sync), so a clip that buffers is not cut short; this figure
       drives the progress bar and, plus 4 s, a fallback for a clip that stalls for good. */
    const dwell = () => {
      const v = vids[act];
      let ms = 8000;
      if (known(v)) {
        if (v.duration - v.currentTime < 1.5) restart(act); /* arrived near its end: show it whole */
        ms = (v.duration - v.currentTime) * 1000;
      }
      cards[act].style.setProperty("--dwell", `${ms}ms`);
      return ms + (known(v) ? 4000 : 0);
    };
    const sync = () => {
      const on = canPlay(), now = Date.now();
      if (on && !firstOn) firstOn = now;
      if (!warm && on && (vids[act].readyState >= 4 || now - firstOn > 5000)) warm = true;
      vids.forEach((v, i) => {
        cards[i].classList.toggle("is-on", on);
        if (on) { if ((warm || i === act || i === (act + 1) % cards.length) && v.paused && now >= retryAt) v.play().catch(() => { retryAt = Date.now() + 3000; }); }
        else if (!v.paused) v.pause();
      });
      if (touching && now - touching > 15000) touching = 0; /* a lost touchend never stalls the advance */
      if (!on || blockedRef.current || touching || now < holdUntil) { nextAt = 0; arm(-1); return; }
      if (!nextAt) { nextAt = now + dwell(); arm(act); return; }
      const v = vids[act];
      if ((known(v) && v.duration - v.currentTime < 0.35) || now >= nextAt) {
        act = (act + 1) % cards.length;
        setActive(act);
        goTo(act);
        restart(act);
        nextAt = now + dwell();
        armed = -1;
        arm(act);
      }
    };
    const hold = () => { holdUntil = Date.now() + 6000; sync(); };
    let rt = 0;
    const onScroll = () => {
      window.clearTimeout(rt);
      rt = window.setTimeout(() => { const a = computeActive(); if (a !== act) { act = a; setActive(a); restart(a); nextAt = 0; } }, 120);
    };
    /* a finger or mouse button resting on the strip keeps the advance waiting; the 6 s hold starts when it lifts.
       Touches are tracked with touch events: a pan fires pointercancel while the finger is still down. */
    const down = (e: Event) => { if (e.type === "touchstart" || (e as PointerEvent).pointerType === "mouse") touching = Date.now(); };
    const up = (e: Event) => { if (e.type.startsWith("touch") || (e as PointerEvent).pointerType === "mouse") { touching = 0; hold(); } };
    const HOLD = ["pointerdown", "touchstart", "wheel", "focusin", "keydown"], DOWN = ["touchstart", "pointerdown"], UP = ["touchend", "touchcancel", "pointerup", "pointercancel"];
    track.addEventListener("scroll", onScroll, { passive: true });
    HOLD.forEach((ev) => track.addEventListener(ev, hold, { passive: true }));
    DOWN.forEach((ev) => track.addEventListener(ev, down, { passive: true }));
    UP.forEach((ev) => track.addEventListener(ev, up, { passive: true }));
    let io: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver((es) => { inView = es[es.length - 1].isIntersecting; sync(); }, { threshold: 0.25 });
      io.observe(track);
    } else inView = true;
    document.addEventListener("visibilitychange", sync);
    const onRm = () => { userPaused = rm.matches; setPaused(userPaused); sync(); };
    rm.addEventListener?.("change", onRm);
    const timer = window.setInterval(sync, 250);
    ctl.current = {
      toggle: () => { userPaused = !userPaused; setPaused(userPaused); holdUntil = Date.now() + 2000; sync(); },
      realign: () => goTo(act, false),
    };
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(rt);
      io?.disconnect();
      track.removeEventListener("scroll", onScroll);
      HOLD.forEach((ev) => track.removeEventListener(ev, hold));
      DOWN.forEach((ev) => track.removeEventListener(ev, down));
      UP.forEach((ev) => track.removeEventListener(ev, up));
      document.removeEventListener("visibilitychange", sync);
      rm.removeEventListener?.("change", onRm);
    };
  }, []);

  /* the language switch flips the strip's direction: put the active slide back at the start edge */
  useEffect(() => { ctl.current.realign(); }, [lang]);

  return (
    <section className="qm-reel" aria-labelledby="qm-reel-h" aria-roledescription={t.carousel}>
      <div className="qm-reel__head" data-rv>
        <h2 className="qm-reel__title" id="qm-reel-h">{t.kitchen}</h2>
        <button type="button" className="qm-reel__toggle" onClick={() => ctl.current.toggle()}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            {paused ? <path d="M8 5.5v13l10.5-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
          </svg>
          <span>{paused ? t.play : t.pause}</span>
        </button>
      </div>
      <ul className="qm-reel__track" ref={trackRef}>
        {clips.map((c, i) => (
          <li key={c.clip} className="qm-rcard" aria-roledescription={t.slide} aria-label={t.of(i + 1, clips.length)}>
            <video muted loop playsInline preload="none" poster={`${assets}/reel/${c.clip}.webp`} width={720} height={900} aria-hidden="true" tabIndex={-1}>
              <source src={`${assets}/reel/${c.clip}.mp4`} type="video/mp4" />
            </video>
            <p className="qm-rcard__cap">
              <span className="qm-rcard__name">{c.name}</span>
              {c.price !== null && <span className="qm-rcard__price"><bdi>{c.price}</bdi><SarSymbol size={14} /></span>}
            </p>
            <button type="button" className="qm-rcard__hit" aria-haspopup={c.dish ? "dialog" : undefined} aria-label={c.dish ? `${t.details} ${c.name}` : `${c.name}: ${t.goto}`} onClick={(e) => c.go(e.currentTarget)} />
            <span className="qm-rcard__prog" aria-hidden="true"><i /></span>
          </li>
        ))}
      </ul>
      <div className="qm-reel__dots" aria-hidden="true">
        {clips.map((c, i) => <i key={c.clip} data-on={i === active ? "" : undefined} />)}
      </div>
    </section>
  );
}

/* ---------- dish view: figures other than total calories fold under "more" (native <details>, tree list) ---------- */
export function QmMore({ nutrition, lang }: { nutrition: PublicNutrition | null | undefined; lang: Lang }) {
  const facts = nutrition?.facts;
  if (!facts?.length) return null;
  const t = X[lang];
  /* values are stored as printed ("28–32", "2 h 25 min", "none"); only the unit words are localised */
  const value = (v: string, unit: string | undefined) =>
    [...v.split(" "), unit ?? ""].filter(Boolean).map((w) => t.units[w] ?? (/^\d/.test(w) ? `\u2066${w}\u2069` : w)).join(" ");
  return (
    <details className="qm-more" data-dv>
      <summary>
        <span>{t.more}</span>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </summary>
      <ul className="qm-more__tree">
        {facts.map(([k, v, u], i) => (
          <li key={i}><span>{t.facts[k] ?? k}</span><bdi>{value(v, u)}</bdi></li>
        ))}
      </ul>
    </details>
  );
}

/* Hallmark · component set: video hero · clip reel · "more" disclosure · genre: atmospheric
 * theme: custom "inhale" skin (night-green room from the wordmark's green, bulb-amber accent, Readex Pro + Jost)
 * pre-emit critique: P4 H4 E4 S5 R4 V3 · states: hero poster/playing/paused · reel playing/paused/held · more closed/open/absent
 * Motion: transform + opacity only; reduced motion = posters only, no advance. */
export const QM_EXTRAS_CSS = `
.qm[data-skin="inhale"]{
  --color-paper:oklch(14.5% 0.02 160);--color-paper-2:oklch(19% 0.024 160);--color-paper-3:oklch(24% 0.028 160);
  --color-rule:oklch(32% 0.03 160);--color-ink:oklch(95% 0.02 95);--color-ink-soft:oklch(84% 0.022 95);
  --color-ink-mute:oklch(73% 0.024 100);--color-accent:oklch(78% 0.105 88);--color-accent-hi:oklch(85% 0.1 90);
  --color-on-accent:oklch(18% 0.03 155);--color-focus:oklch(89% 0.12 96);--color-bar:oklch(14.5% 0.02 160 / .72);
  --color-line-accent:oklch(78% 0.105 88 / .42);--color-line-soft:oklch(95% 0.02 95 / .09);
  --color-scrim:oklch(8% 0.012 160 / .66);--color-shade-0:oklch(10% 0.016 160 / 0);--color-shadow:oklch(5% 0.01 160 / .55);
  --color-sheen:oklch(95% 0.02 95 / .07);
  --font-ar:"Readex Pro",system-ui,"Segoe UI",Tahoma,sans-serif;--font-display:"Readex Pro",system-ui,sans-serif;
  --font-latin:"Jost","Readex Pro",system-ui,sans-serif;
}
.qm{--color-shade:oklch(10% 0.016 160 / .86);--color-prog:oklch(95% 0.02 95 / .24)}
.qm[data-skin="inhale"] .qm-sheet::backdrop{background:oklch(8% 0.012 160 / .66)}
/* Inhale's photos are a mix of portrait, square and 3:2 shots, stored as 800x800 with the whole dish in frame */
.qm[data-skin="inhale"] :is(.qm-cmedia,.qm-sheet__pic){aspect-ratio:1}

/* video hero */
.qm-hero{padding:0 0 var(--space-md)}
.qm-hero__film{position:relative;height:min(118vw,68svh,540px);overflow:hidden;background:var(--color-paper-3)}
.qm-hero__poster,.qm-hero__video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 42%}
.qm-hero__video{opacity:0;transition:opacity 320ms linear}
.qm-hero__video.is-on{opacity:1}
.qm-hero__film::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(var(--color-shade) 0%,var(--color-shade-0) 22%,var(--color-shade-0) 44%,var(--color-shade) 78%,var(--color-paper) 96%)}
.qm-hero__toggle{position:absolute;z-index:1;inset-block-start:var(--space-sm);inset-inline-end:var(--space-sm);background:var(--color-bar)}
.qm-hero__lock{position:relative;margin-top:calc(-1 * var(--space-2xl));padding-inline:var(--gutter)}
.qm-hero .qm-head__tile{width:min(58%,250px);margin:0 auto var(--space-md)}
.qm-hero .qm-head__tile img{display:block;width:100%;height:auto}
.qm-hero__latin{margin-top:var(--space-2xs);font-family:var(--font-latin);font-size:var(--text-xs);letter-spacing:.3em;text-transform:uppercase;color:var(--color-accent)}
.qm-mark{width:44%;max-width:96px;height:auto;opacity:.9}
.qm-sheet__nomedia .qm-mark{width:auto;max-width:none;height:112px}

/* clip reel */
.qm-reel{padding-top:var(--space-md)}
.qm-reel__head{display:flex;align-items:center;justify-content:space-between;gap:var(--space-sm);padding-inline:var(--gutter);margin-bottom:var(--space-sm)}
.qm-reel__title{font-family:var(--font-display);font-weight:700;font-size:var(--text-xl);line-height:1.3}
.qm-reel__toggle{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2xs);min-width:44px;min-height:44px;padding-inline:var(--space-sm);border-radius:999px;border:1px solid var(--color-line-soft);background:transparent;color:var(--color-ink-soft);font:inherit;font-size:var(--text-sm);font-weight:500;cursor:pointer;white-space:nowrap;transition:transform var(--dur-micro) var(--ease-out),border-color var(--dur-short) var(--ease-out)}
.qm-reel__toggle svg{width:16px;height:16px;flex:none}
.qm-reel__toggle:active{transform:scale(.97)}
.qm-reel__track{display:flex;gap:var(--space-sm);overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;padding-inline:var(--gutter);scroll-padding-inline:var(--gutter);scrollbar-width:none}
.qm-reel__track::-webkit-scrollbar{display:none}
.qm-rcard{position:relative;flex:0 0 min(74%,300px);aspect-ratio:4/5;scroll-snap-align:start;border-radius:var(--radius-md);overflow:hidden;background:var(--color-paper-3);border:1px solid var(--color-line-soft);transition:transform var(--dur-micro) var(--ease-out)}
.qm-rcard:has(.qm-rcard__hit:active){transform:scale(.97)}
.qm-rcard video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.qm-rcard__cap{position:absolute;inset-inline:0;bottom:0;display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:0 var(--space-xs);padding:var(--space-2xl) var(--space-md) var(--space-md);background:linear-gradient(to top,var(--color-shade),var(--color-shade-0));pointer-events:none}
.qm-rcard__name{font-weight:700;font-size:var(--text-md);line-height:1.35;color:var(--color-ink);overflow-wrap:anywhere;min-width:0}
.qm-rcard__price{display:inline-flex;align-items:center;gap:.2em;font-weight:700;font-size:var(--text-md);color:var(--color-accent-hi);white-space:nowrap}
.qm-rcard__hit{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;border-radius:inherit;background:transparent;cursor:pointer}
.qm .qm-rcard__hit:focus-visible{outline-offset:-3px}
.qm-rcard__prog{position:absolute;top:var(--space-sm);inset-inline:var(--space-md);height:3px;border-radius:2px;background:var(--color-prog);overflow:hidden;opacity:0;transition:opacity var(--dur-short) linear;pointer-events:none}
.qm-rcard__prog i{display:block;height:100%;background:var(--color-accent-hi);transform:scaleX(0);transform-origin:100% 50%}
.qm[dir="ltr"] .qm-rcard__prog i{transform-origin:0 50%}
.qm-rcard.is-timing .qm-rcard__prog{opacity:1}
.qm-rcard.is-timing .qm-rcard__prog i{animation:qm-prog var(--dwell,8s) linear forwards}
@keyframes qm-prog{to{transform:scaleX(1)}}
.qm-reel__dots{display:flex;justify-content:center;gap:6px;margin-top:var(--space-sm)}
.qm-reel__dots i{width:6px;height:6px;border-radius:999px;background:var(--color-rule);transition:background-color var(--dur-short) var(--ease-out)}
.qm-reel__dots i[data-on]{background:var(--color-accent)}
@media (hover:hover) and (pointer:fine){.qm-reel__toggle:hover{border-color:var(--color-line-accent)}}

/* "more" disclosure in the dish view */
.qm-more{border-bottom:1px solid var(--color-line-soft)}
.qm-more summary{display:flex;align-items:center;justify-content:space-between;gap:var(--space-sm);min-height:48px;list-style:none;cursor:pointer;color:var(--color-accent);font-size:var(--text-sm);font-weight:500}
.qm-more summary::-webkit-details-marker{display:none}
.qm-more summary svg{flex:none;transition:transform var(--dur-short) var(--ease-out)}
.qm-more[open] summary svg{transform:rotate(180deg)}
.qm-more summary:active{color:var(--color-accent-hi)}
@media (hover:hover) and (pointer:fine){.qm-more summary:hover{color:var(--color-accent-hi)}}
.qm-more__tree{padding:0 0 var(--space-sm);padding-inline-start:var(--space-xs)}
.qm-more__tree li{position:relative;display:flex;justify-content:space-between;gap:var(--space-md);padding-block:var(--space-2xs);padding-inline-start:var(--space-lg);font-size:var(--text-sm);line-height:1.7;color:var(--color-ink-soft)}
.qm-more__tree li::before{content:"";position:absolute;inset-inline-start:0;top:0;bottom:0;border-inline-start:1px solid var(--color-line-accent)}
.qm-more__tree li:last-child::before{bottom:50%}
.qm-more__tree li::after{content:"";position:absolute;inset-inline-start:0;top:50%;width:var(--space-md);border-top:1px solid var(--color-line-accent)}
.qm-more__tree li bdi{color:var(--color-ink);white-space:nowrap}

@media (prefers-reduced-motion:reduce){
  .qm-hero__video,.qm-hero__toggle{display:none}
  .qm-reel__toggle,.qm-rcard,.qm-reel__dots i,.qm-more summary svg{transition:none}
  .qm-reel__toggle:active,.qm-rcard:has(.qm-rcard__hit:active){transform:none}
  .qm-reel__track{scroll-behavior:auto}
}
`;
