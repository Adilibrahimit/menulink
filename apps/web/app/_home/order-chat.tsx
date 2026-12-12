"use client";

// The WhatsApp message a restaurant receives, written line by line while on screen (same layout
// as buildWhatsAppMessage in app/m/[slug]/checkout-core.ts). An example order, labelled as one.
import { useEffect, useRef, useState } from "react";
import s from "./home.module.css";

const LINES = [
  "🌟 *طلب جديد · KO-KO Chicky Licky* 🌟",
  "🔖 *رقم الطلب:* #١٠٤",
  "━━━━━━━━━━━━━━",
  "📦 *نوع الطلب:* استلام",
  "👤 *الاسم:* نورة الشمري",
  "━━━━━━━━━━━━━━",
  "🛒 *تفاصيل الطلب (٢ أصناف):*",
  "🍽️ ١. *بروستد عادي* (٤ قطع)",
  "   📊 الكمية: ٢ × ٢٠ = *٤٠ ر.س*",
  "🍽️ ٢. *تندر حار* (وجبة)",
  "   📊 الكمية: ١ × ٢٤ = *٢٤ ر.س*",
  "━━━━━━━━━━━━━━",
  "💰 *المجموع: ٦٤٫٠٠ ر.س*",
];

// WhatsApp bold: *text*
function Line({ text }: { text: string }) {
  const parts = text.split(/(\*[^*]+\*)/g);
  return (
    <span className={s.line}>
      {parts.map((p, i) => (p.startsWith("*") && p.endsWith("*") ? <b key={i}>{p.slice(1, -1)}</b> : <span key={i}>{p}</span>))}
    </span>
  );
}

export default function OrderChat() {
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(LINES.length); return; }
    let visible = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = (k: number) => {
      t = setTimeout(() => {
        if (!visible) return tick(k); // wait until it is on screen
        if (k > LINES.length) { setShown(0); return tick(0); } // hold, then start over
        setShown(k);
        tick(k + 1);
      }, k === 0 ? 900 : k > LINES.length ? 4200 : 380);
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.4 });
    io.observe(box.current!);
    tick(0);
    return () => { clearTimeout(t); io.disconnect(); };
  }, []);

  return (
    <div ref={box} className={s.chat} dir="rtl">
      <p className="text-center text-[11px] text-on-surface-variant mb-3">مثال على طلب يوصلك</p>
      {shown === 0 ? (
        <div className={s.typing} aria-hidden><i /><i /><i /></div>
      ) : (
        <div className={s.bubble} aria-label="مثال لرسالة طلب على واتساب">
          {LINES.slice(0, shown).map((l, i) => <Line key={i} text={l} />)}
        </div>
      )}
    </div>
  );
}
