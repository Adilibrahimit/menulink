"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { SLUG_TO_IMG } from "@/lib/koko-images";
import { IMG, sizedImage, fallbackToOriginal } from "@/lib/image-url";
import SarSymbol from "./sar-symbol";
import type { PublicMenu, PublicMenuItem, PublicCategory } from "./types";
import type { ThemeConfig } from "@/lib/themes";
import { PoweredBy } from "./powered-by";

export default function HeritageListMenu({
  menu,
  theme,
}: {
  menu: PublicMenu;
  theme: ThemeConfig;
}) {
  // Hero overrides — default to the original Mazaj literals so existing tenants are unchanged.
  const brandMark = theme.heroBrandMark ?? "dallah";
  const taglineEn =
    theme.heroTaglineEn === undefined
      ? "Making memories, one cup at a time"
      : theme.heroTaglineEn;
  const totalItems = menu.categories.reduce((sum, c) => sum + c.items.length, 0);
  const heroStats = theme.heroStats ?? [
    { value: "24/7", label_ar: "مفتوح" },
    { value: "+18", label_ar: "كبار" },
    { value: "__count__", label_ar: "تصنيف" },
  ];
  const resolveStat = (v: string) =>
    v === "__count__"
      ? String(menu.categories.length)
      : v === "__items__"
      ? String(totalItems)
      : v;
  // Bilingual menu (English under Arabic). Off by default → existing tenants stay Arabic-only.
  const bilingual = theme.bilingual ?? false;

  const [activeId, setActiveId] = useState<string>(menu.categories[0]?.id ?? "");
  const pillRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sections = menu.categories
      .map((c) => document.getElementById(c.id))
      .filter(Boolean) as HTMLElement[];
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        }
      },
      { rootMargin: "-100px 0px -60% 0px" },
    );

    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [menu.categories]);

  useEffect(() => {
    const pill = pillRefs.current[activeId];
    if (pill) {
      pill.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [activeId]);

  const scrollTo = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <main
      className="min-h-[100dvh]"
      style={{
        fontFamily: "var(--font-body)",
        background: "var(--bg)",
        color: "var(--ink)",
        backgroundImage:
          "radial-gradient(circle at 50% 50%, rgba(var(--dot-color),0.04) 1px, transparent 1px), radial-gradient(circle at 0% 0%, rgba(var(--dot-color),0.025) 1px, transparent 1px)",
        backgroundSize: "32px 32px, 24px 24px",
        backgroundPosition: "0 0, 16px 16px",
      }}
    >
      {/* HERO */}
      <header
        className="relative text-center overflow-hidden isolate"
        style={{
          background: "var(--header-bg)",
          color: "var(--header-text)",
          padding: "32px 24px 40px",
          borderBottom: "1px solid var(--accent-gold)",
          boxShadow: "0 4px 12px rgba(15,45,38,0.15)",
        }}
      >
        {/* Decorative radial glows */}
        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            top: -100, right: -80, width: 280, height: 280, zIndex: 0,
            background: "radial-gradient(circle, rgba(var(--dot-color),0.12) 0%, transparent 70%)",
          }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            bottom: -120, left: -60, width: 240, height: 240, zIndex: 0,
            background: "radial-gradient(circle, rgba(var(--dot-color),0.1) 0%, transparent 70%)",
          }}
        />

        <div className="relative z-10">
          <BrandMark kind={brandMark} />

          <h1
            className="text-[28px] font-bold mb-1"
            style={{
              fontFamily: "var(--font-display)",
              letterSpacing: "-0.5px",
              color: "var(--header-text)",
            }}
          >
            {menu.restaurant.name}
          </h1>

          {/* Ornamental divider */}
          <div className="flex items-center justify-center gap-2.5 mx-auto max-w-[220px] my-2.5">
            <span className="flex-1 h-px opacity-50" style={{ background: "var(--accent-gold)" }} />
            <span
              className="w-[5px] h-[5px] rounded-full"
              style={{
                background: "var(--accent-gold)",
                boxShadow: "0 0 0 3px rgba(var(--dot-color),0.15)",
              }}
            />
            <span className="flex-1 h-px opacity-50" style={{ background: "var(--accent-gold)" }} />
          </div>

          {taglineEn && (
            <p
              className="text-sm italic mb-0.5"
              style={{
                fontFamily: "'Cormorant Garamond', Georgia, serif",
                color: "var(--accent-gold)",
                letterSpacing: "0.5px",
              }}
            >
              {taglineEn}
            </p>
          )}

          {menu.restaurant.tagline_ar && (
            <p
              className="text-[13px] font-light opacity-75"
              style={{ fontFamily: "var(--font-body)" }}
            >
              {menu.restaurant.tagline_ar}
            </p>
          )}

          {/* Info bar */}
          <div
            className="flex justify-center gap-7 mt-[22px] pt-[18px]"
            style={{ borderTop: "1px solid rgba(var(--dot-color),0.2)" }}
          >
            {heroStats.map((s, i) => (
              <div key={i} className="text-center">
                <div
                  className="text-lg font-semibold leading-none"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", color: "var(--accent-gold)" }}
                >
                  {resolveStat(s.value)}
                </div>
                <div className="text-[10px] tracking-widest opacity-70 mt-1 uppercase">{s.label_ar}</div>
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* CATEGORY NAV — pills on dark emerald */}
      <nav
        className="sticky top-0 z-50 py-3"
        style={{
          background: "var(--header-bg)",
          borderBottom: "1px solid var(--accent-gold)",
        }}
      >
        <div
          ref={scrollRef}
          className="flex gap-2 px-4 overflow-x-auto"
          style={{ scrollbarWidth: "none" }}
        >
          {menu.categories.map((cat) => {
            const isActive = activeId === cat.id;
            return (
              <button
                key={cat.id}
                ref={(el) => { pillRefs.current[cat.id] = el; }}
                onClick={() => scrollTo(cat.id)}
                className="shrink-0 px-4 py-[7px] rounded-md text-[13px] whitespace-nowrap transition-all duration-150"
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: isActive ? 600 : 500,
                  letterSpacing: "0.3px",
                  border: isActive
                    ? "1px solid var(--accent-gold)"
                    : "1px solid rgba(var(--dot-color),0.4)",
                  color: isActive ? "var(--header-bg)" : "var(--header-text)",
                  background: isActive ? "var(--accent-gold)" : "transparent",
                  boxShadow: isActive ? "0 2px 8px rgba(var(--dot-color),0.3)" : "none",
                }}
              >
                {cat.name_ar}
              </button>
            );
          })}
        </div>
      </nav>

      {/* MENU SECTIONS */}
      <div className="max-w-[800px] mx-auto pb-[60px]">
        {menu.categories.map((cat: PublicCategory) => (
          <section
            key={cat.id}
            id={cat.id}
            className="px-5 pt-8 pb-2"
            style={{ scrollMarginTop: "80px" }}
          >
            {/* Section header with ornamental line */}
            <div className="text-center mb-6 relative">
              <div className="absolute top-1/2 right-[10%] left-[10%] h-px opacity-40" style={{ background: "var(--accent-gold)" }} />
              <span
                className="relative z-10 inline-block px-5 text-2xl font-bold"
                style={{
                  fontFamily: "var(--font-display)",
                  color: "var(--header-bg)",
                  background: "var(--bg)",
                }}
              >
                {cat.name_ar}
                {bilingual && cat.name_en && (
                  <span
                    className="block text-[15px] font-semibold tracking-[0.18em] uppercase mt-1"
                    style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", color: "var(--accent-gold)" }}
                  >
                    {cat.name_en}
                  </span>
                )}
              </span>
              {/* Three-dot ornament */}
              <div className="flex justify-center items-center gap-1.5 mt-3">
                <span className="w-5 h-px opacity-50" style={{ background: "var(--accent-gold)" }} />
                <span className="w-1 h-1 rounded-full" style={{ background: "var(--accent-gold)" }} />
                <span className="w-5 h-px opacity-50" style={{ background: "var(--accent-gold)" }} />
              </div>
            </div>

            {/* Items grid — two cards per row (RzRz-style, Mazaj theme) */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5">
              {cat.items.map((item: PublicMenuItem) => (
                <HeritageItem key={item.id} item={item} bilingual={bilingual} />
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* FOOTER */}
      <footer
        className="text-center"
        style={{
          background: "var(--header-bg)",
          color: "var(--header-text)",
          padding: "40px 24px 32px",
          borderTop: "1px solid var(--accent-gold)",
          marginTop: "40px",
        }}
      >
        <div className="flex justify-center items-center gap-2 mb-5">
          <span className="w-[30px] h-px opacity-50" style={{ background: "var(--accent-gold)" }} />
          <span style={{ color: "var(--accent-gold)", fontSize: 14 }}>☕</span>
          <span className="w-[30px] h-px opacity-50" style={{ background: "var(--accent-gold)" }} />
        </div>
        <p className="text-xl font-bold mb-1.5" style={{ fontFamily: "var(--font-display)" }}>
          {menu.restaurant.name}
        </p>
        {taglineEn && (
          <p
            className="text-[13px] italic mb-6"
            style={{
              fontFamily: "'Cormorant Garamond', Georgia, serif",
              color: "var(--accent-gold)",
              letterSpacing: "0.5px",
            }}
          >
            {taglineEn}
          </p>
        )}
        {menu.restaurant.address_ar && (
          <p className="text-xs opacity-60 mt-4">📍 {menu.restaurant.address_ar}</p>
        )}
        <p className="text-[10px] opacity-40 mt-6"><PoweredBy slug={menu.restaurant.slug} /></p>
      </footer>
    </main>
  );
}

function BrandMark({ kind }: { kind: "dallah" | "coffee-cup" | "olive-branch" }) {
  if (kind === "olive-branch") {
    return (
      <svg className="mx-auto mb-3.5" width="72" height="44" viewBox="0 0 120 72" fill="none">
        {/* stem */}
        <path d="M 8 52 Q 60 34 112 20" stroke="var(--accent-gold)" strokeWidth="2.2" strokeLinecap="round" />
        {/* leaves: alternating above/below the stem */}
        {[
          [26, 46, -30], [40, 42, 32], [54, 37, -34], [68, 33, 30], [82, 29, -36], [96, 25, 28],
        ].map(([x, y, r], i) => (
          <ellipse
            key={i} cx={x} cy={y + (r < 0 ? -7 : 7)} rx="9" ry="3.6"
            transform={`rotate(${r} ${x} ${y + (r < 0 ? -7 : 7)})`}
            stroke="var(--accent-gold)" strokeWidth="1.8" fill="none"
          />
        ))}
        {/* olives */}
        <ellipse cx="47" cy="49" rx="3.4" ry="4.6" fill="var(--accent-gold)" opacity="0.9" />
        <ellipse cx="75" cy="41" rx="3.4" ry="4.6" fill="var(--accent-gold)" opacity="0.9" />
      </svg>
    );
  }
  if (kind === "coffee-cup") {
    return (
      <svg className="mx-auto mb-3.5" width="56" height="56" viewBox="0 0 100 100" fill="none">
        {/* steam */}
        <path
          d="M 42 18 Q 38 24 42 30 M 52 16 Q 48 23 52 30 M 62 18 Q 58 24 62 30"
          stroke="var(--accent-gold)" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.85"
        />
        {/* cup */}
        <path
          d="M 28 40 L 72 40 L 68 66 Q 66 74 56 74 L 44 74 Q 34 74 32 66 Z"
          stroke="var(--accent-gold)" strokeWidth="2.5" strokeLinejoin="round" fill="none"
        />
        {/* handle */}
        <path
          d="M 72 46 Q 84 46 84 55 Q 84 63 70 62"
          stroke="var(--accent-gold)" strokeWidth="2.5" strokeLinecap="round" fill="none"
        />
        {/* saucer */}
        <path d="M 24 80 L 76 80" stroke="var(--accent-gold)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="mx-auto mb-3.5" width="56" height="56" viewBox="0 0 100 100" fill="none">
      <path
        d="M 30 35 Q 30 25 40 25 L 55 25 Q 60 25 60 30 L 60 32 L 70 38 L 65 42 L 60 40 L 60 55 Q 60 70 50 75 L 35 75 Q 25 70 25 55 L 25 40 Q 25 35 30 35 Z"
        stroke="var(--accent-gold)" strokeWidth="2.5" strokeLinejoin="round" fill="none"
      />
    </svg>
  );
}

function HeritageItem({ item, bilingual }: { item: PublicMenuItem; bilingual: boolean }) {
  const img = sizedImage(item.image_url ?? SLUG_TO_IMG[item.slug] ?? null, IMG.card);
  const subtitle = item.description_ar || null;
  const hasMultipleVariants = item.variants.length > 1;
  const singleVariant = item.variants[0];
  const isAsk = singleVariant?.price === 0 && singleVariant?.label === "اسأل";

  return (
    <article
      className="rounded-xl overflow-hidden transition-all duration-150 flex flex-col group"
      style={{
        background: "var(--card-bg)",
        border: "1px solid transparent",
        boxShadow: "0 2px 8px rgba(42,24,16,0.06), 0 1px 2px rgba(42,24,16,0.04)",
      }}
    >
      {/* Image on top — large, square */}
      <div
        className="relative w-full aspect-square overflow-hidden grid place-items-center"
        style={{ background: "linear-gradient(135deg, var(--header-bg) 0%, var(--card-fallback-to) 100%)" }}
      >
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img}
            alt={item.name_ar}
            loading="lazy"
            decoding="async"
            width={400}
            height={400}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" onError={fallbackToOriginal} />
        ) : (
          <svg width="64" height="64" viewBox="0 0 32 32" fill="none" style={{ color: "var(--accent-gold)", opacity: 0.5 }}>
            <ellipse cx="16" cy="16" rx="9" ry="13" stroke="currentColor" strokeWidth="1.8" />
            <path d="M 16 4 Q 16 16 16 28" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-col gap-1.5 p-3 flex-1">
        <h3
          className="text-[15px] font-semibold leading-snug"
          style={{ fontFamily: "var(--font-display)", color: "var(--ink)" }}
        >
          {item.name_ar}
          {bilingual && item.name_en && item.name_en !== item.name_ar && (
            <span
              className="block text-[14.5px] font-bold leading-snug mt-1"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", color: "var(--header-bg)", letterSpacing: "0.2px" }}
            >
              {item.name_en}
            </span>
          )}
        </h3>
        {subtitle && (
          <p
            className="text-[11px]"
            style={{ fontFamily: "var(--font-body)", color: "var(--text-secondary)", lineHeight: 1.4 }}
          >
            {subtitle}
          </p>
        )}

        {/* Calorie badge */}
        {item.calories_kcal != null && item.calories_kcal > 0 && (
          <span
            className="inline-flex w-fit items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
            style={{ background: "var(--bg)", color: "var(--calorie-text)", border: "1px solid var(--divider)" }}
          >
            🔥 {item.calories_kcal} سعرة
          </span>
        )}

        {/* Price — pinned to the bottom of the card */}
        <div className="mt-auto pt-1.5">
          {!hasMultipleVariants ? (
            isAsk ? (
              <span style={{ fontFamily: "var(--font-display)", fontWeight: 500, fontSize: 14, color: "var(--calorie-text)" }}>
                اسأل
              </span>
            ) : singleVariant?.price != null ? (
              <span
                className="inline-flex items-center gap-1"
                style={{
                  fontFamily: "'Cormorant Garamond', Georgia, serif",
                  fontWeight: 600,
                  fontSize: 22,
                  lineHeight: 1,
                  color: "var(--header-bg)",
                }}
              >
                {singleVariant.price}
                <SarSymbol size={15} />
              </span>
            ) : null
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {item.variants.map((v) => (
                <span
                  key={v.key}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-semibold"
                  style={{ background: "var(--bg)", color: "var(--ink)" }}
                >
                  {v.label && <span className="text-[11px] opacity-70">{v.label}</span>}
                  <span style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 15, fontWeight: 600 }}>
                    {v.price}
                  </span>
                  <SarSymbol size={10} />
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
