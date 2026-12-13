"use client";

// Lemonada's menu: a port of the qr-menu skill page (Bona Beta / Mr Punjab, Al-Khuzamah) into
// MenuLink, minus the kitchen-clip reel and the WhatsApp dock (display-only tenant). Dark olive
// re-theme of the template tokens; two dishes per row at every width; 3:2 photo frame (Lemonada's
// own photos are 3:2 shots stored padded to 800x800 — a centred 3:2 crop removes exactly the
// padding bands and keeps the whole plate).
// Motion = the template's MKT-046 reveals + MKT-051 dish view, re-written as React (no DOM
// rewriting of React-owned nodes). Fail-open: content is only hidden once JS is confirmed running.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IMG, sizedImage, fallbackToOriginal } from "@/lib/image-url";
import SarSymbol from "./sar-symbol";
import { ALLERGEN_MAP } from "@/lib/allergens";
import type { AllergenKey, PublicMenu, PublicMenuItem } from "./types";
import type { ThemeConfig } from "@/lib/themes";
import { QM_EXTRAS_CSS, QmHero, QmMore, QmReel, type QmClip } from "./qm-extras";
import { PoweredBy } from "./powered-by";

type Flat = { item: PublicMenuItem; secAr: string; secEn: string | null; shisha: boolean };

const ALG_EN: Record<AllergenKey, string> = {
  gluten: "Gluten (wheat)", dairy: "Milk & dairy", eggs: "Eggs", fish: "Fish", shellfish: "Shellfish",
  peanuts: "Peanuts", tree_nuts: "Tree nuts", soy: "Soy", sesame: "Sesame", celery: "Celery",
  mustard: "Mustard", sulfites: "Sulphites", lupin: "Lupin", mollusks: "Molluscs",
};
type Lang = "ar" | "en";

/* Two separate menus: Arabic (RTL) and English (LTR), switched by the toggle in the top bar. */
const T = {
  ar: {
    sections: "أقسام المنيو", search: "ابحث في المنيو", ph: "ابحث باسم الصنف",
    results: (n: number, t: number) => `النتائج: ${n} من ${t}`,
    empty: "لا يوجد صنف بهذا الاسم. جرّب كلمة أخرى بالعربي أو بالإنجليزي، أو تصفّح الأقسام.",
    view: "عرض", kcal: "سعرة", kcalLong: "سعرة حرارية", from: "من", ask: "اسأل",
    close: "إغلاق", prev: "الصنف السابق", next: "الصنف التالي", lang: "اللغة",
    count: (a: number, b: number) => `${a} من ${b}`,
    allergen: "اسأل الموظف عن مسببات الحساسية.", general: "الوصف عام وقد تختلف المكونات.",
    allergens: "قد يحتوي على", shisha: "معسّل",
    calNote: "يحتاج البالغون إلى ٢٠٠٠ سعرة حرارية في المتوسط يومياً وقد تختلف الاحتياجات الفردية من السعرات الحرارية من شخص لشخص. تتوفر معلومات غذائية اضافية عند الطلب.",
    photoNote: "الصور للتوضيح وقد يختلف شكل الطبق عند التقديم.",
  },
  en: {
    sections: "Menu sections", search: "Search the menu", ph: "Search by dish name",
    results: (n: number, t: number) => `Results: ${n} of ${t}`,
    empty: "No dish by that name. Try another word in English or Arabic, or browse the sections.",
    view: "View", kcal: "kcal", kcalLong: "kcal", from: "from", ask: "Ask",
    close: "Close", prev: "Previous dish", next: "Next dish", lang: "Language",
    count: (a: number, b: number) => `${a} of ${b}`,
    allergen: "Ask staff about allergens.", general: "General description; ingredients may vary.",
    allergens: "May contain", shisha: "Shisha",
    calNote: "Adults need an average of 2,000 calories a day; individual needs may vary. Additional nutritional information is available on request.",
    photoNote: "Photos are for illustration; the dish may look different when served.",
  },
};
const LANG_KEY = "qm-lang";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/* Arabic-normalised search (tashkeel/tatweel stripped, alef forms, taa marbuta, alef maqsura) */
function norm(s: string | null | undefined) {
  return (s || "")
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[“”"'’.\-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function Price({ item, size, lang }: { item: PublicMenuItem; size: number; lang: Lang }) {
  const vs = item.variants;
  if (!vs.length) return null;
  if (vs.length === 1 && vs[0].price === 0) return <span>{T[lang].ask}</span>;
  const p = vs.length === 1 ? vs[0].price : Math.min(...vs.map((v) => v.price));
  return (
    <span className="qm-price">
      {vs.length > 1 && <span className="qm-from">{T[lang].from} </span>}
      <bdi>{p}</bdi>
      <SarSymbol size={size} />
    </span>
  );
}

/* total calories: the integer when set (an admin edit wins), else the range the menu prints */
const kcalOf = (item: PublicMenuItem) => item.calories_kcal || item.nutrition?.kcal || null;

function Leaf({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <ellipse cx="16" cy="16" rx="9" ry="13" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16 4Q16 16 16 28" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/* rising-smoke glyph for the «معسّل» tag — the same idea as Wadi's shisha badge, so fruit photos read as hookah flavours */
function Smoke() {
  return (
    <svg viewBox="0 0 24 28" fill="none" aria-hidden="true">
      <path d="M9 27c-2.5-3.2 2.2-4.5 0-7.6S11.2 15 9 11.8 11.2 7 9 3.8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M16 27c-2.2-2.8 1.9-4 0-6.7s1.9-4 0-6.7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}

export default function GardenEditorialMenu({ menu, theme }: { menu: PublicMenu; theme: ThemeConfig }) {
  const r = menu.restaurant;
  const sections = useMemo(() => menu.categories.filter((c) => c.items.length), [menu.categories]);
  const flat: Flat[] = useMemo(
    () => sections.flatMap((c) => c.items.map((item) => ({ item, secAr: c.name_ar, secEn: c.name_en, shisha: c.slug.startsWith("shisha") }))),
    [sections],
  );
  const keys = useMemo(
    () => flat.map(({ item }) => `${norm(item.name_ar)} ${norm(item.name_en)} ${norm(item.name_ar + (item.name_en ?? "")).replace(/\s/g, "")}`),
    [flat],
  );

  const [q, setQ] = useState("");
  const term = norm(q);
  const hits = useMemo(() => {
    const flatTerm = term.replace(/\s/g, "");
    return keys.map((k) => !term || k.includes(term) || k.includes(flatTerm));
  }, [keys, term]);
  const nHits = hits.filter(Boolean).length;
  const visible = useMemo(() => flat.map((_, i) => i).filter((i) => hits[i]), [flat, hits]);

  const rootRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLUListElement>(null);
  const indRef = useRef<HTMLLIElement>(null);
  const dlgRef = useRef<HTMLDialogElement>(null);
  const sheetImgRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const [lang, setLang] = useState<Lang>("ar");
  const t = T[lang];
  const nm = (ar: string, en: string | null | undefined) => (lang === "en" ? en?.trim() || ar : ar);
  const switched = useRef(false);
  useEffect(() => {
    try { if (localStorage.getItem(LANG_KEY) === "en") setLang("en"); } catch { /* storage blocked: stay Arabic */ }
  }, []);
  const switchLang = (l: Lang) => {
    if (l === lang) return;
    switched.current = true;
    setLang(l);
    try { localStorage.setItem(LANG_KEY, l); } catch { /* per-device convenience only */ }
  };

  /* ---------- reveals, image shimmer→fade, photo settle, section rules, ripple, sticky shade ---------- */
  useEffect(() => {
    const root = rootRef.current!;
    (window as unknown as { __qmReady?: boolean }).__qmReady = true;
    const rm = reduced();

    root.querySelectorAll<HTMLElement>(".qm-cmedia").forEach((m) => {
      const img = m.querySelector("img");
      const done = () => m.classList.add("is-loaded");
      if (!img || img.complete) done();
      else { img.addEventListener("load", done, { once: true }); img.addEventListener("error", done, { once: true }); }
    });

    const show = (el: HTMLElement, delay: number) => {
      el.classList.add("in");
      if (rm) return;
      el.style.animationDelay = delay ? `${delay}ms` : "";
      el.classList.add("go");
    };
    const onEnd = (e: AnimationEvent) => {
      const el = e.target as HTMLElement;
      if (e.animationName === "qm-rise") { el.classList.remove("go"); el.style.animationDelay = ""; }
      else if (e.animationName === "qm-ripple") el.remove();
    };
    root.addEventListener("animationend", onEnd);

    [".qm-head__tile", ".qm-head h1", ".qm-head__line"].forEach((s, k) => {
      const el = root.querySelector<HTMLElement>(s);
      if (el) show(el, k * 90);
    });

    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-rv]"));
    let io: IntersectionObserver | null = null;
    if (rm || !("IntersectionObserver" in window)) {
      targets.forEach((el) => { el.classList.add("in", "on"); });
    } else {
      let first = true;
      io = new IntersectionObserver((es) => {
        let k = 0;
        const stag = first;
        first = false;
        es.forEach((en) => {
          if (!en.isIntersecting) return;
          const el = en.target as HTMLElement;
          io!.unobserve(el);
          show(el, stag ? Math.min(k++, 6) * 50 : 0);
          el.classList.add("on"); /* section rule draws in */
          const img = el.querySelector<HTMLElement>(".qm-cmedia img");
          img?.animate([{ transform: "scale(1.06)" }, { transform: "none" }], { duration: 700, easing: EASE });
        });
      }, { rootMargin: "0px 0px 600px 0px" });
      targets.forEach((el) => io!.observe(el));
    }

    const TAP = ".qm-chip,.qm-ibtn,.qm-open";
    const onDown = (e: PointerEvent) => {
      if (reduced() || e.button > 0) return;
      const el = (e.target as HTMLElement).closest?.(TAP) as HTMLElement | null;
      if (!el || (el as HTMLButtonElement).disabled) return;
      const b = el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      const d = 2 * Math.hypot(Math.max(x, b.width - x), Math.max(y, b.height - y));
      const s = document.createElement("span");
      s.className = "qm-ripple";
      s.setAttribute("aria-hidden", "true");
      s.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px`;
      el.appendChild(s);
    };
    document.addEventListener("pointerdown", onDown, { passive: true });

    return () => {
      io?.disconnect();
      root.removeEventListener("animationend", onEnd);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);

  /* ---------- chip strip: scroll-spy + one indicator that slides to the active chip ---------- */
  const currentRef = useRef<string | null>(null);
  const indPos = useRef({ x: 0, w: 0 });
  const moveInd = useCallback((anim: boolean) => {
    const ind = indRef.current, strip = stripRef.current, id = currentRef.current;
    const chip = id ? strip?.querySelector<HTMLElement>(`[data-chip="${id}"]`) : null;
    const li = chip?.parentElement;
    if (!ind || !li) return;
    const x = li.offsetLeft - ind.offsetLeft, w = li.offsetWidth, p = indPos.current;
    ind.style.transition = "none";
    ind.style.width = `${w}px`;
    const animate = anim && p.w && !reduced();
    if (animate) {
      ind.style.transform = `translateX(${p.x}px) scaleX(${p.w / w})`;
      void ind.offsetWidth;
      ind.style.transition = "";
    }
    ind.style.transform = `translateX(${x}px)`;
    if (!animate) { void ind.offsetWidth; ind.style.transition = ""; }
    indPos.current = { x, w };
  }, []);

  useEffect(() => {
    const root = rootRef.current!, strip = stripRef.current!;
    const setActive = (id: string) => {
      if (id === currentRef.current) return;
      const prev = currentRef.current ? strip.querySelector(`[data-chip="${currentRef.current}"]`) : null;
      prev?.removeAttribute("aria-current");
      currentRef.current = id;
      const c = strip.querySelector<HTMLElement>(`[data-chip="${id}"]`);
      if (!c) return;
      c.setAttribute("aria-current", "true");
      moveInd(true);
      const sr = strip.getBoundingClientRect(), cr = c.getBoundingClientRect();
      if (cr.left < sr.left || cr.right > sr.right) strip.scrollBy({ left: cr.left + cr.width / 2 - (sr.left + sr.width / 2) });
    };
    const spy = () => {
      const secs = Array.from(root.querySelectorAll<HTMLElement>(".qm-sec:not([hidden])"));
      if (!secs.length) return;
      const line = root.querySelector(".qm-chips")!.getBoundingClientRect().bottom + 24;
      let id = secs[0].id;
      for (const s of secs) if (s.getBoundingClientRect().top <= line) id = s.id;
      setActive(id);
    };
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        spy();
        root.classList.toggle("is-scrolled", window.scrollY > 4);
      });
    };
    const onResize = () => moveInd(false);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    document.fonts?.ready.then(() => moveInd(false));
    onScroll();
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onResize); };
  }, [moveInd]);

  /* language switched: re-place the chip indicator (direction flipped) + a quick crossfade */
  useIsoLayoutEffect(() => {
    moveInd(false);
    if (!switched.current || reduced()) return;
    switched.current = false;
    rootRef.current?.querySelectorAll<HTMLElement>(".qm-chips ul, main, .qm-foot").forEach((el) =>
      el.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: EASE }));
  }, [lang, moveInd]);

  const goSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
  };

  /* ---------- dish view: <dialog> + one history entry so Back closes it ---------- */
  const [cur, setCur] = useState<number | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [closing, setClosing] = useState(false);
  const opening = useRef(false);
  const stepped = useRef(false);
  const srcImg = useRef<HTMLElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const viaHistory = useRef(false);
  const closingRef = useRef(false);
  const swapT = useRef<number>();

  /* the sharp 800px photo is a different URL from the card's 400px one, so it was fetched (and transformed) cold on tap.
     Start that fetch as soon as a finger/pointer lands on a card, and again for the previous/next dish while one is open. */
  const warmed = useRef(new Set<string>());
  const warm = useCallback((i: number | undefined) => {
    if (i === undefined) return;
    const u = sizedImage(flat[i]?.item.image_url, IMG.detail);
    if (!u || warmed.current.has(u)) return;
    warmed.current.add(u);
    const im = new Image();
    im.decoding = "async";
    im.src = u;
  }, [flat]);

  const openSheet = (i: number, from: HTMLElement) => {
    const dlg = dlgRef.current!;
    opener.current = from;
    srcImg.current = from.closest(".qm-card")?.querySelector<HTMLElement>(".qm-cmedia img") ?? null;
    opening.current = true;
    setCur(i);
    if (!dlg.open) {
      dlg.showModal();
      document.documentElement.style.overflow = "hidden";
      try { history.pushState({ qmSheet: 1 }, ""); viaHistory.current = true; } catch { viaHistory.current = false; }
    }
  };

  const reallyClose = useCallback(() => {
    const dlg = dlgRef.current!;
    if (!dlg.open || closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => {
      dlg.close();
      closingRef.current = false;
      setClosing(false);
      setCur(null);
      document.documentElement.style.overflow = "";
      opener.current?.focus({ preventScroll: true });
    }, reduced() ? 160 : 460);
  }, []);

  const closeSheet = useCallback(() => {
    if (viaHistory.current && (history.state as { qmSheet?: number } | null)?.qmSheet) {
      viaHistory.current = false;
      history.back();
    } else reallyClose();
  }, [reallyClose]);

  useEffect(() => {
    const onPop = () => { viaHistory.current = false; reallyClose(); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [reallyClose]);

  const pos = cur === null ? -1 : visible.indexOf(cur);
  const list = pos === -1 && cur !== null ? flat.map((_, i) => i) : visible;
  const at = cur === null ? -1 : list.indexOf(cur);

  const step = (dir: number) => {
    const nx = list[at + dir];
    if (nx === undefined || closingRef.current) return;
    setSwapping(true);
    window.clearTimeout(swapT.current);
    swapT.current = window.setTimeout(() => { stepped.current = true; setCur(nx); setSwapping(false); }, reduced() ? 0 : 140);
  };

  useEffect(() => {
    if (at < 0) return;
    warm(list[at + 1]);
    warm(list[at - 1]);
  }, [at, list, warm]);

  /* opening sequence: photo flies from its card (FLIP), paper fades in, name rises word by word, details stagger */
  useIsoLayoutEffect(() => {
    if (cur === null) return;
    const dlg = dlgRef.current!;
    const words = Array.from(titleRef.current?.querySelectorAll<HTMLElement>(".qm-w > span") ?? []);
    const rise = (delay: number) =>
      words.forEach((s, i) => s.animate([{ transform: "translateY(110%)" }, { transform: "none" }], { duration: 760, delay: delay + i * 85, easing: EASE, fill: "backwards" }));
    dlg.scrollTop = 0;
    if (reduced()) { opening.current = stepped.current = false; return; }
    if (opening.current) {
      opening.current = false;
      bgRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: EASE });
      const img = sheetImgRef.current, from = srcImg.current;
      let flew = false;
      if (img && from) {
        const a = from.getBoundingClientRect(), b = img.getBoundingClientRect();
        if (b.width && a.bottom > 0 && a.top < window.innerHeight) {
          img.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})` }, { transform: "none" }], { duration: 680, easing: EASE });
          flew = true;
        }
      }
      if (img && !flew) img.animate([{ opacity: 0, transform: "scale(1.06)" }, { opacity: 1, transform: "none" }], { duration: 760, easing: EASE });
      rise(200);
      Array.from(dlg.querySelectorAll<HTMLElement>("[data-dv]")).forEach((el, i) =>
        el.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: 300 + i * 70, easing: EASE, fill: "backwards" }));
    } else if (stepped.current) {
      stepped.current = false;
      rise(80);
    }
  }, [cur]);

  const it = cur === null ? null : flat[cur];
  const sheetImg = it ? sizedImage(it.item.image_url, IMG.detail) : null;
  /* same URL as the card image → already in the browser cache → shows instantly while the sharp one loads over it */
  const sheetThumb = it ? sizedImage(it.item.image_url, IMG.card) : null;
  const [hiFor, setHiFor] = useState<string | null>(null);
  const multi = it && it.item.variants.length > 1;
  const sheetDesc = it ? (lang === "en" ? it.item.description_en : it.item.description_ar) : null;
  const sheetAlg = it?.item.allergens?.length ? it.item.allergens : null;
  const tagEn = theme.heroTaglineEn ?? null;
  const [brandEn, lineEn] = (tagEn ?? r.name).split("·").map((x) => x.trim());
  const sheetKcal = it ? kcalOf(it.item) : null;

  /* optional extras (theme.qm): skin, video hero, clip reel — see qm-extras.tsx */
  const qm = theme.qm;
  const clips = (qm?.reel ?? []).flatMap((c): QmClip[] => {
    const media = { clip: c.clip, video: c.video ?? `${qm!.assets}/reel/${c.clip}.mp4`, poster: c.poster ?? `${qm!.assets}/reel/${c.clip}.webp` };
    if (c.item) {
      const i = flat.findIndex((f) => f.item.slug === c.item);
      if (i < 0) return [];
      const vs = flat[i].item.variants;
      return [{ ...media, name: (lang === "en" ? c.en : c.ar) ?? nm(flat[i].item.name_ar, flat[i].item.name_en), price: vs.length === 1 ? vs[0].price : null, dish: true, go: (from: HTMLElement) => openSheet(i, from) }];
    }
    const sec = sections.find((s) => s.slug === c.section);
    if (!sec) return [];
    return [{ ...media, name: (lang === "en" ? c.en : c.ar) ?? nm(sec.name_ar, sec.name_en), price: null, dish: false, go: () => goSection(sec.id) }];
  });
  const mark = qm ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="qm-mark" src={`${qm.assets}/logo-mark.png`} width={256} height={256} alt="" />
  ) : null;

  return (
    <div ref={rootRef} className="qm" data-skin={qm?.skin} lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      {/* only hide-for-reveal once JS is confirmed running; un-hide if the app never hydrates */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            "(function(){var d=document.documentElement;if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;d.classList.add('qm-js');setTimeout(function(){if(!window.__qmReady)d.classList.remove('qm-js')},4000)})()",
        }}
      />
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {qm && <style dangerouslySetInnerHTML={{ __html: QM_EXTRAS_CSS }} />}

      <div className="qm-col">
        <header className="qm-top">
          <span className="qm-top__word" lang="en" dir="ltr">{brandEn.toUpperCase()}</span>
          <div className="qm-lang" role="group" aria-label={t.lang} data-on={lang} dir="ltr">
            <span className="qm-lang__thumb" aria-hidden="true" />
            <button type="button" lang="ar" aria-pressed={lang === "ar"} onClick={() => switchLang("ar")}>عربي</button>
            <button type="button" lang="en" aria-pressed={lang === "en"} onClick={() => switchLang("en")}>EN</button>
          </div>
        </header>

        <nav className="qm-chips" aria-label={t.sections}>
          <ul ref={stripRef}>
            {sections.map((c) => (
              <li key={c.id}>
                <button type="button" className="qm-chip" data-chip={c.id} onClick={() => goSection(c.id)}>{nm(c.name_ar, c.name_en)}</button>
              </li>
            ))}
            <li ref={indRef} className="qm-chips__ind" role="none" aria-hidden="true" />
          </ul>
        </nav>

        <main>
          {qm?.heroTagline ? (
            <QmHero assets={qm.assets} tagline={qm.heroTagline} lang={lang} video={qm.heroVideo} poster={qm.heroPoster} />
          ) : (
            <section className="qm-head" aria-labelledby="qm-h">
              <h1 id="qm-h">{lang === "en" ? brandEn : r.name}</h1>
              {lang === "en" ? lineEn && <p className="qm-head__line">{lineEn}</p> : r.tagline_ar && <p className="qm-head__line">{r.tagline_ar}</p>}
            </section>
          )}
          {qm && clips.length > 0 && <QmReel clips={clips} lang={lang} blocked={cur !== null} />}

          <div className="qm-find" role="search" data-rv>
            <label className="qm-find__box">
              <span className="qm-sr">{t.search}</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
              <input type="search" placeholder={t.ph} autoComplete="off" enterKeyHint="search" aria-describedby="qm-status" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <p className="qm-find__status" id="qm-status" aria-live="polite">{term && nHits ? t.results(nHits, flat.length) : ""}</p>
          </div>
          {term && !nHits && <p className="qm-find__empty">{t.empty}</p>}

          {(() => {
            let n = 0;
            return sections.map((c) => {
              const start = n;
              n += c.items.length;
              const any = c.items.some((_, j) => hits[start + j]);
              const isShisha = c.slug.startsWith("shisha");
              return (
                <section key={c.id} id={c.id} className="qm-sec" hidden={!any}>
                  <h2 className="qm-sec__head" data-rv>
                    {nm(c.name_ar, c.name_en)}
                  </h2>
                  <div className="qm-grid">
                    {c.items.map((item, j) => {
                      const i = start + j;
                      const img = sizedImage(item.image_url, IMG.card);
                      return (
                        <article key={item.id} className="qm-card" hidden={!hits[i]} data-rv>
                          <div className={img ? "qm-cmedia" : "qm-cmedia is-loaded qm-cmedia--none"}>
                            {img ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={img} alt={nm(item.name_ar, item.name_en)} loading="lazy" decoding="async" width={400} height={267} onError={fallbackToOriginal} />
                            ) : (
                              mark ?? <Leaf />
                            )}
                            {isShisha && <span className="qm-tag"><Smoke />{t.shisha}</span>}
                          </div>
                          <div className="qm-cbody">
                            <h3 className="qm-car">{nm(item.name_ar, item.name_en)}</h3>
                            <p className="qm-cmeta">
                              <span className="qm-cprice"><Price item={item} size={13} lang={lang} /></span>
                              {kcalOf(item) ? <span className="qm-ccal"><bdi>{kcalOf(item)}</bdi> {t.kcal}</span> : null}
                            </p>
                          </div>
                          <button type="button" className="qm-open" aria-label={`${t.view} ${nm(item.name_ar, item.name_en)}`} onPointerDown={() => warm(i)} onFocus={() => warm(i)} onClick={(e) => openSheet(i, e.currentTarget)} />
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            });
          })()}
        </main>

        <footer className="qm-foot" data-rv>
          <p className="qm-foot__name">{lang === "en" ? brandEn : r.name}</p>
          {lang === "ar" && r.address_ar && <p className="qm-foot__note">{r.address_ar}</p>}
          <p className="qm-foot__note">{t.calNote}</p>
          <p className="qm-foot__note">{t.photoNote}</p>
          <p className="qm-foot__by"><PoweredBy slug={r.slug} lang={lang === "en" ? "en" : "ar"} /></p>
        </footer>
      </div>

      <dialog
        ref={dlgRef}
        className={`qm-sheet${closing ? " is-closing" : ""}${swapping ? " is-swap" : ""}`}
        aria-labelledby="qm-sh-ar"
        onCancel={(e) => { e.preventDefault(); closeSheet(); }}
        onClick={(e) => { if (e.target === dlgRef.current) closeSheet(); }}
      >
        <div ref={bgRef} className="qm-sheet__bg" aria-hidden="true" />
        <div className="qm-sheet__bar" data-dv>
          <button type="button" className="qm-ibtn" onClick={closeSheet} aria-label={t.close}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          <div className="qm-sheet__nav">
            <button type="button" className="qm-ibtn" disabled={at <= 0} onClick={() => step(-1)} aria-label={t.prev}>
              <svg className="qm-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
            <span className="qm-sheet__count" aria-live="polite">{at >= 0 ? t.count(at + 1, list.length) : ""}</span>
            <button type="button" className="qm-ibtn" disabled={at < 0 || at >= list.length - 1} onClick={() => step(1)} aria-label={t.next}>
              <svg className="qm-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
          </div>
        </div>
        {it && (
          <>
            {sheetImg ? (
              <div className="qm-sheet__media">
                <div ref={sheetImgRef} key={it.item.id} className="qm-sheet__pic">
                  {/* eslint-disable @next/next/no-img-element */}
                  {sheetThumb && <img className="qm-sheet__lo" src={sheetThumb} alt="" aria-hidden="true" width={400} height={267} />}
                  <img
                    className={`qm-sheet__hi${hiFor === it.item.id ? " is-in" : ""}`}
                    ref={(el) => { if (el?.complete && el.naturalWidth) setHiFor(it.item.id); }}
                    src={sheetImg}
                    alt={nm(it.item.name_ar, it.item.name_en)}
                    width={800}
                    height={533}
                    onLoad={() => setHiFor(it.item.id)}
                    onError={fallbackToOriginal}
                  />
                  {/* eslint-enable @next/next/no-img-element */}
                </div>
              </div>
            ) : (
              <div className="qm-sheet__nomedia">{mark ?? <Leaf size={56} />}</div>
            )}
            <div className={`qm-sheet__body${sheetImg ? "" : " is-plain"}`}>
              <p className="qm-sheet__sec" data-dv>
                {nm(it.secAr, it.secEn)}
                {it.shisha && <span className="qm-tag qm-tag--in"><Smoke />{t.shisha}</span>}
              </p>
              <h2 className="qm-sheet__ar" id="qm-sh-ar" ref={titleRef} key={`${it.item.id}-${lang}`}>
                {nm(it.item.name_ar, it.item.name_en).split(/\s+/).map((w, k) => (
                  <span key={k}>{k > 0 && " "}<span className="qm-w"><span>{w}</span></span></span>
                ))}
              </h2>
              {sheetDesc && <p className="qm-sheet__desc" data-dv>{sheetDesc}</p>}
              <div className="qm-sheet__meta" data-dv>
                {multi ? (
                  <ul className="qm-sheet__variants">
                    {it.item.variants.map((v) => (
                      <li key={v.key}><span>{v.label}</span><span className="qm-price"><bdi>{v.price}</bdi><SarSymbol size={15} /></span></li>
                    ))}
                  </ul>
                ) : (
                  <span className="qm-sheet__price"><Price item={it.item} size={18} lang={lang} /></span>
                )}
                {sheetKcal ? (
                  <span className="qm-sheet__cal">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.6-8.3.4 1.9 1.4 3 2.6 3.6C11.6 7 13 4.6 15.2 3c-.3 2.6.7 4.6 1.9 6.4 1.2 1.7 1.9 3.3 1.9 5.3C19 18.4 16 21 12 21z" /></svg>
                    <span><bdi>{sheetKcal}</bdi> {t.kcalLong}</span>
                  </span>
                ) : null}
              </div>
              <QmMore key={it.item.id} nutrition={it.item.nutrition} lang={lang} />
              {sheetAlg && (
                <div className="qm-sheet__alg" data-dv>
                  <p className="qm-sheet__algh">{t.allergens}</p>
                  <ul>
                    {sheetAlg.map((k) => (
                      <li key={k}>{lang === "en" ? ALG_EN[k] ?? k : ALLERGEN_MAP.get(k)?.label_ar ?? k}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="qm-sheet__note" data-dv>{qm && sheetDesc ? `${t.general} ` : ""}{t.allergen}</p>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}

/* Hallmark · macrostructure: qr-menu port (Mr Punjab v3 / Bona Beta) · tone: editorial, dark · anchor hue: olive 120
 * Template tokens re-themed dark olive (Lemonada poster: deep olive + sage). Motion: transform + opacity only;
 * reduced-motion collapses to instant. Two columns at every width; 3:2 photo frame. */
const CSS = `
.qm{
  --color-paper:oklch(17% 0.018 122);--color-paper-2:oklch(21.5% 0.022 122);--color-paper-3:oklch(26% 0.026 122);
  --color-rule:oklch(34% 0.03 120);--color-ink:oklch(95% 0.014 95);--color-ink-soft:oklch(85% 0.022 100);
  --color-ink-mute:oklch(73% 0.028 110);--color-accent:oklch(74% 0.085 118);--color-accent-hi:oklch(84% 0.08 108);
  --color-on-accent:oklch(19% 0.025 122);--color-focus:oklch(89% 0.1 100);--color-bar:oklch(17% 0.018 122 / .74);
  --color-line-accent:oklch(74% 0.085 118 / .42);--color-line-soft:oklch(95% 0.014 95 / .09);
  --color-scrim:oklch(9% 0.012 122 / .66);--color-shade-0:oklch(11% 0.014 122 / 0);--color-shadow:oklch(6% 0.01 122 / .55);
  --color-sheen:oklch(95% 0.014 95 / .07);
  --font-ar:"Tajawal",system-ui,"Segoe UI",Tahoma,sans-serif;--font-display:"Amiri","Tajawal",serif;
  --font-latin:"Cormorant Garamond",Georgia,serif;
  --space-3xs:2px;--space-2xs:4px;--space-xs:8px;--space-sm:12px;--space-md:16px;--space-lg:24px;--space-xl:32px;--space-2xl:48px;
  --text-xs:.8125rem;--text-sm:.875rem;--text-base:1rem;--text-md:1.0625rem;--text-lg:1.25rem;--text-xl:1.5rem;
  --radius-md:18px;--ease-out:cubic-bezier(0.16,1,0.3,1);--ease-in:cubic-bezier(.5,0,.75,0);--ease-reveal:cubic-bezier(.2,.7,.2,1);
  --dur-micro:110ms;--dur-short:200ms;--col:760px;--gutter:16px;--bar-h:52px;--chips-h:60px;--z:200;
  min-height:100dvh;background:var(--color-paper);color:var(--color-ink);font-family:var(--font-ar);font-size:var(--text-base);
  line-height:1.6;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent;color-scheme:dark;overflow-x:clip;
}
.qm *,.qm *::before,.qm *::after{box-sizing:border-box}
.qm img,.qm svg{display:block;max-width:100%}
.qm h1,.qm h2,.qm h3,.qm p,.qm ul{margin:0}
.qm ul{padding:0;list-style:none}
.qm :focus-visible{outline:2px solid var(--color-focus);outline-offset:3px}
.qm [lang="en"]{font-family:var(--font-latin)}
.qm-col{position:relative;width:100%;max-width:var(--col);margin-inline:auto;padding-bottom:var(--space-lg)}
@media (min-width:48rem){.qm-col{border-inline:1px solid var(--color-line-soft)}}
.qm-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

/* top bar + chip strip */
.qm-top{position:sticky;top:0;z-index:var(--z);display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--space-sm);padding-inline:var(--gutter);height:var(--bar-h);background:var(--color-bar);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2)}
.qm-top__word{justify-self:start;min-width:0;overflow:hidden;text-overflow:ellipsis;font-family:var(--font-latin);font-weight:600;font-size:var(--text-sm);letter-spacing:.32em;color:var(--color-accent-hi);white-space:nowrap;padding-inline-start:.32em}
/* language switch: two halves, one thumb that slides (always laid out LTR: عربي | EN) */
.qm-lang{justify-self:end;position:relative;display:grid;grid-template-columns:1fr 1fr;padding:3px;border-radius:999px;border:1px solid var(--color-line-accent);background:var(--color-paper-2)}
.qm-lang button{position:relative;z-index:1;min-width:52px;min-height:36px;padding-inline:var(--space-sm);border:0;border-radius:999px;background:transparent;color:var(--color-ink-soft);font:inherit;font-size:var(--text-sm);font-weight:700;line-height:1;cursor:pointer;transition:color var(--dur-short) var(--ease-out)}
.qm-lang button[lang="en"]{font-family:var(--font-latin);font-size:var(--text-md);letter-spacing:.06em}
.qm-lang button[aria-pressed="true"]{color:var(--color-on-accent)}
.qm-lang__thumb{position:absolute;top:3px;bottom:3px;left:3px;width:calc(50% - 3px);border-radius:999px;background:var(--color-accent);transition:transform 360ms var(--ease-out)}
.qm-lang[data-on="en"] .qm-lang__thumb{transform:translateX(100%)}
.qm-lang button:active{transform:scale(.96)}
@media (hover:hover) and (pointer:fine){.qm-lang button[aria-pressed="false"]:hover{color:var(--color-ink)}}
.qm-chips{position:sticky;top:var(--bar-h);z-index:var(--z);height:var(--chips-h);display:flex;align-items:center;background:var(--color-bar);border-bottom:1px solid var(--color-line-soft);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2)}
.qm-chips ul{position:relative;display:flex;gap:var(--space-xs);width:100%;overflow-x:auto;overscroll-behavior-x:contain;padding-inline:var(--gutter);scrollbar-width:none}
.qm-chips ul::-webkit-scrollbar{display:none}
.qm-chips li{position:relative;z-index:1;flex:none}
.qm-chip{position:relative;overflow:hidden;display:inline-flex;align-items:center;min-height:44px;padding-inline:var(--space-md);border-radius:999px;border:1px solid var(--color-line-soft);background:transparent;font:inherit;font-size:var(--text-sm);font-weight:700;color:var(--color-ink-soft);white-space:nowrap;cursor:pointer;transition:color var(--dur-short) var(--ease-out),border-color var(--dur-short) var(--ease-out),transform var(--dur-micro) var(--ease-out)}
.qm-chip[aria-current="true"]{color:var(--color-on-accent);border-color:transparent}
.qm-chip:active{transform:scale(.97)}
.qm-chips li.qm-chips__ind{position:absolute;z-index:0;top:50%;left:0;height:44px;margin-top:-22px;border-radius:999px;background:var(--color-accent);transform-origin:0 50%;pointer-events:none;transition:transform 340ms var(--ease-reveal)}
.qm-top::before,.qm-chips::before{content:"";position:absolute;inset:0;z-index:-1;background:var(--color-paper);opacity:0;transition:opacity var(--dur-short) linear;pointer-events:none}
.qm-chips::after{content:"";position:absolute;inset-inline:0;top:100%;height:14px;background:linear-gradient(var(--color-shadow),var(--color-shade-0));opacity:0;transition:opacity var(--dur-short) linear;pointer-events:none}
.qm.is-scrolled .qm-top::before,.qm.is-scrolled .qm-chips::before{opacity:.6}
.qm.is-scrolled .qm-chips::after{opacity:1}

/* head */
.qm-head{padding:var(--space-xl) var(--gutter) var(--space-sm);text-align:center}
.qm-head h1{font-family:var(--font-display);font-weight:700;font-size:clamp(2.2rem,9vw,2.8rem);line-height:1.2;overflow-wrap:anywhere;min-width:0}
.qm-head__line{margin-top:var(--space-2xs);font-size:var(--text-sm);color:var(--color-ink-mute)}

/* search */
.qm-find{padding:var(--space-lg) var(--gutter) 0}
.qm-find__box{position:relative;display:block}
.qm-find__box svg{position:absolute;top:50%;inset-inline-start:var(--space-md);width:18px;height:18px;transform:translateY(-50%);color:var(--color-ink-mute);pointer-events:none}
.qm-find input{width:100%;min-height:48px;padding-inline:calc(var(--space-md) + 26px) var(--space-md);border-radius:999px;border:1px solid var(--color-line-soft);background:var(--color-paper-2);color:var(--color-ink);font:inherit;font-size:var(--text-base)}
.qm-find input::placeholder{color:var(--color-ink-mute)}
.qm-find input:focus-visible{outline:2px solid var(--color-focus);outline-offset:2px;border-color:var(--color-line-accent)}
.qm-find__status{margin-top:var(--space-xs);font-size:var(--text-sm);color:var(--color-ink-mute);min-height:1.6em}
.qm-find__empty{margin:var(--space-lg) var(--gutter) 0;padding:var(--space-lg) var(--space-md);border:1px dashed var(--color-rule);border-radius:var(--radius-md);text-align:center;color:var(--color-ink-soft);line-height:1.7}

/* sections: heading + drawn rule, two dishes per row at every width */
.qm-sec{padding:var(--space-xl) var(--gutter) 0;scroll-margin-top:calc(var(--bar-h) + var(--chips-h) + var(--space-xs))}
.qm-sec[hidden],.qm-card[hidden]{display:none}
.qm-sec__head{position:relative;margin-bottom:var(--space-lg);padding-bottom:var(--space-sm);font-family:var(--font-display);font-weight:700;font-size:var(--text-xl);line-height:1.3}
.qm-sec__head::after{content:"";position:absolute;inset-inline-start:0;bottom:0;width:64px;height:2px;border-radius:2px;background:var(--color-accent);transform:scaleX(0);transform-origin:right center;transition:transform 900ms var(--ease-out) 120ms}
.qm-sec__head.on::after{transform:scaleX(1)}
.qm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-sm)}
@media (min-width:40rem){.qm-grid{gap:var(--space-md)}}

/* card: 3:2 photo frame, whole card opens the dish view */
.qm-card{position:relative;min-width:0;display:flex;flex-direction:column;border-radius:var(--radius-md);overflow:hidden;background:var(--color-paper-2);border:1px solid var(--color-line-soft);transition:transform var(--dur-micro) var(--ease-out),border-color var(--dur-short) var(--ease-out)}
.qm-card:has(.qm-open:active){transform:scale(.97)}
.qm-cmedia{position:relative;aspect-ratio:3/2;overflow:hidden;background:var(--color-paper-3)}
.qm-cmedia img{width:100%;height:100%;object-fit:cover;object-position:center;transition:transform 900ms var(--ease-out)}
.qm-cmedia--none{display:grid;place-items:center;color:var(--color-accent);opacity:.9;background:radial-gradient(circle at 50% 45%,var(--color-paper-3),var(--color-paper-2))}
.qm-cmedia--none svg{opacity:.55}
.qm-cbody{flex:1;display:flex;flex-direction:column;gap:var(--space-3xs);padding:var(--space-sm)}
.qm-car{font-weight:700;font-size:var(--text-md);line-height:1.35;overflow-wrap:anywhere}
.qm-cmeta{margin-top:auto;padding-top:var(--space-xs);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2xs) var(--space-xs)}
.qm-cprice{font-weight:700;font-size:var(--text-md);color:var(--color-accent-hi);white-space:nowrap}
.qm-price{display:inline-flex;align-items:center;gap:4px}
.qm-from{font-size:var(--text-xs);font-weight:500;color:var(--color-ink-mute)}
.qm-ccal{font-size:var(--text-xs);color:var(--color-ink-mute);white-space:nowrap}
.qm-open{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;border-radius:inherit;background:transparent;color:var(--color-ink);cursor:pointer;overflow:hidden;-webkit-appearance:none;appearance:none}
.qm-open:focus-visible{outline-offset:-2px}
@media (hover:hover) and (pointer:fine){
  .qm-card:has(.qm-open:hover){border-color:var(--color-line-accent)}
  .qm-card:has(.qm-open:hover) .qm-cmedia img{transform:scale(1.05)}
  .qm-chip:hover{border-color:var(--color-line-accent);color:var(--color-ink)}
  .qm-ibtn:hover{border-color:var(--color-line-accent)}
}
/* image: shimmer while loading, then fade in */
.qm-js .qm-cmedia:not(.is-loaded)::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(100deg,var(--color-shade-0) 30%,var(--color-sheen) 50%,var(--color-shade-0) 70%);animation:qm-shimmer 1.3s linear infinite;pointer-events:none}
.qm-js .qm-cmedia img{opacity:0;transition:opacity 220ms var(--ease-reveal),transform 900ms var(--ease-out)}
.qm-js .qm-cmedia.is-loaded img{opacity:1}
@keyframes qm-shimmer{from{transform:translateX(-100%)}to{transform:translateX(100%)}}

/* footer */
.qm-foot{margin-top:var(--space-2xl);padding:var(--space-xl) var(--gutter) var(--space-lg);border-top:1px solid var(--color-line-soft);text-align:center}
.qm-foot__name{margin-top:var(--space-xs);font-family:var(--font-display);font-weight:700;font-size:var(--text-xl)}
.qm-foot__note{max-width:34rem;margin:var(--space-sm) auto 0;font-size:var(--text-sm);line-height:1.7;color:var(--color-ink-mute)}
.qm-foot__by{margin-top:var(--space-lg);font-size:var(--text-xs);letter-spacing:.08em;color:var(--color-ink-mute);opacity:.7}

/* reveals (hidden only when JS runs; from-keyframe + backwards fill so the press scale still works after) */
.qm-js .qm :is(.qm-head__tile,.qm-head h1,.qm-head__line,[data-rv]):not(.in){opacity:0}
.qm .go{animation:qm-rise 260ms var(--ease-reveal) backwards}
@keyframes qm-rise{from{opacity:0;transform:translate3d(0,14px,0)}}

/* tap ripple */
.qm-ripple{position:absolute;border-radius:50%;background:currentColor;opacity:0;transform:scale(0);pointer-events:none;animation:qm-ripple 520ms var(--ease-reveal)}
@keyframes qm-ripple{from{opacity:.2;transform:scale(0)}to{opacity:0;transform:scale(1)}}

/* dish view: its own full-screen page */
.qm-sheet{position:fixed;inset:0;margin:0 auto;width:100%;max-width:100%;height:100dvh;max-height:100dvh;padding:0;border:0;border-radius:0;background:transparent;color:var(--color-ink);overflow:auto;overscroll-behavior:contain;font-family:var(--font-ar)}
.qm-sheet::backdrop{background:oklch(9% 0.012 122 / .66)}
.qm-sheet[open]::backdrop{animation:qm-fade 640ms var(--ease-out)}
.qm-sheet.is-closing{animation:qm-out 440ms var(--ease-in) forwards}
.qm-sheet.is-closing::backdrop{animation:qm-fade-out 440ms var(--ease-in) forwards}
.qm-sheet > *{max-width:var(--col);margin-inline:auto}
.qm-sheet__bg{position:fixed;top:0;bottom:0;left:50%;width:min(100vw,var(--col));transform:translateX(-50%);z-index:-1;background:var(--color-paper);pointer-events:none}
.qm-sheet__bar{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:var(--space-xs);padding:var(--space-xs) var(--space-sm);background:var(--color-bar);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border-bottom:1px solid var(--color-line-soft)}
.qm-sheet__nav{display:flex;align-items:center;gap:var(--space-2xs)}
.qm-sheet__count{font-size:var(--text-xs);color:var(--color-ink-mute);min-width:4.5em;text-align:center}
.qm-ibtn{position:relative;overflow:hidden;display:inline-grid;place-items:center;width:44px;height:44px;border-radius:999px;border:1px solid var(--color-line-soft);background:transparent;color:var(--color-ink);cursor:pointer;transition:transform var(--dur-micro) var(--ease-out),border-color var(--dur-short) var(--ease-out)}
.qm-ibtn svg{width:20px;height:20px}
.qm-ibtn:active{transform:scale(.97)}
.qm-ibtn:disabled{opacity:.4;cursor:default}
.qm-sheet__media{position:relative}
.qm-sheet__pic{position:relative;aspect-ratio:3/2;overflow:hidden;background:var(--color-paper-3);transform-origin:0 0}
.qm-sheet__pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.qm-sheet__hi{opacity:0;transition:opacity 320ms var(--ease-reveal)}
.qm-sheet__hi.is-in{opacity:1}
.qm-sheet__media::after{content:"";position:absolute;inset:auto 0 0 0;height:42%;background:linear-gradient(to top,var(--color-paper),transparent);pointer-events:none}
.qm-sheet__nomedia{display:grid;place-items:center;height:160px;color:var(--color-accent);opacity:.6}
.qm-sheet__body{position:relative;margin-top:calc(var(--space-xl) * -1);padding:0 var(--gutter) calc(var(--space-2xl) + env(safe-area-inset-bottom))}
.qm-sheet__body.is-plain{margin-top:0}
.qm-sheet__pic,.qm-sheet__body{transition:opacity 140ms linear}
.qm-sheet.is-swap .qm-sheet__pic,.qm-sheet.is-swap .qm-sheet__body{opacity:0}
.qm-sheet__sec{display:flex;align-items:center;gap:var(--space-xs);font-size:var(--text-sm);font-weight:700;color:var(--color-accent)}
.qm-sheet__sec::before{content:"";flex:none;width:28px;height:2px;border-radius:2px;background:var(--color-accent)}
.qm-sheet__ar{margin-top:var(--space-2xs);font-family:var(--font-display);font-size:clamp(2rem,8.4vw,2.75rem);font-weight:700;line-height:1.25;overflow-wrap:anywhere}
.qm-w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.12em;margin-bottom:-.12em}
.qm-w > span{display:inline-block}
.qm-sheet__desc{margin-top:var(--space-sm);max-width:38ch;font-size:var(--text-md);line-height:1.85;color:var(--color-ink-soft)}
.qm-sheet__meta{display:flex;align-items:center;justify-content:space-between;gap:var(--space-sm);margin-top:var(--space-md);padding-block:var(--space-sm);border-block:1px solid var(--color-line-soft)}
.qm-sheet__price{font-weight:700;font-size:var(--text-xl);color:var(--color-accent-hi);white-space:nowrap}
.qm-sheet__variants{display:grid;gap:var(--space-2xs)}
.qm-sheet__variants li{display:flex;gap:var(--space-md);justify-content:space-between;font-weight:700;color:var(--color-accent-hi)}
.qm-sheet__variants li > span:first-child{color:var(--color-ink-soft);font-weight:500}
.qm-sheet__cal{display:inline-flex;align-items:center;gap:var(--space-2xs);font-size:var(--text-sm);color:var(--color-ink-soft);white-space:nowrap}
.qm-sheet__cal svg{width:16px;height:16px;color:var(--color-accent)}
.qm-sheet__note{margin-top:var(--space-sm);font-size:var(--text-xs);line-height:1.7;color:var(--color-ink-mute)}
.qm-sheet__alg{margin-top:var(--space-md)}
.qm-sheet__algh{font-size:var(--text-sm);font-weight:700;color:var(--color-ink-soft)}
.qm-sheet__alg ul{display:flex;flex-wrap:wrap;gap:var(--space-xs);margin-top:var(--space-xs)}
.qm-sheet__alg li{padding:var(--space-2xs) var(--space-sm);border-radius:999px;border:1px solid var(--color-line-accent);background:var(--color-paper-2);font-size:var(--text-sm);line-height:1.5;color:var(--color-ink)}
/* «معسّل» tag: shisha cards use fruit/herb photos, so each one says it is a hookah flavour */
.qm-tag{position:absolute;z-index:2;top:var(--space-xs);inset-inline-end:var(--space-xs);display:inline-flex;align-items:center;gap:var(--space-2xs);padding:var(--space-3xs) var(--space-sm);border-radius:999px;background:var(--color-accent);color:var(--color-on-accent);font-size:var(--text-xs);font-weight:800;line-height:1.5;box-shadow:0 2px 8px var(--color-shadow);pointer-events:none}
.qm-tag svg{width:10px;height:12px;flex:none}
.qm-tag--in{position:static;margin-inline-start:auto;box-shadow:none}
/* English menu (LTR) */
.qm[lang="en"] :is(.qm-head h1,.qm-sec__head,.qm-car,.qm-sheet__ar,.qm-foot__name){font-family:var(--font-latin);letter-spacing:.01em}
.qm[lang="en"] .qm-car{font-size:1.15rem;line-height:1.25}
.qm[lang="en"] .qm-head h1{font-weight:600}
.qm[lang="en"] .qm-chip{font-weight:600}
.qm[dir="ltr"] .qm-sec__head::after{transform-origin:left center}
.qm[dir="ltr"] .qm-flip{transform:scaleX(-1)}
@keyframes qm-fade{from{opacity:0}}
@keyframes qm-fade-out{to{opacity:0}}
@keyframes qm-out{to{opacity:0;transform:translateY(28px) scale(.985)}}

@media (prefers-reduced-motion:reduce){
  .qm-lang__thumb,.qm-lang button,.qm-chip,.qm-card,.qm-ibtn,.qm-chips li.qm-chips__ind,.qm-cmedia img,.qm-sec__head::after,.qm-sheet__hi{transition:none}
  .qm-chip:active,.qm-ibtn:active,.qm-card:has(.qm-open:active){transform:none}
  .qm-sec__head::after{transform:scaleX(1)}
  .qm-sheet.is-closing,.qm-sheet.is-closing::backdrop{animation:qm-fade-out 150ms linear forwards}
  .qm-sheet[open]::backdrop{animation:none}
  .qm-ripple{animation:none}
}
`;
