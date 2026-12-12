"use client";

// Designs strip: the card nearest the centre stands straight and its neighbours turn toward it in 3D.
// Measured in JS because the scroll-driven CSS version runs backwards in a right-to-left strip (Chromium):
// the centred card stayed dimmed.
import { useEffect, useRef } from "react";
import s from "./home.module.css";

export default function DesignRail({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const ul = ref.current!;
    const update = () => {
      const r = ul.getBoundingClientRect();
      const mid = r.left + r.width / 2;
      let best: HTMLElement | null = null;
      let bestDist = Infinity;
      for (const li of Array.from(ul.children) as HTMLElement[]) {
        const b = li.getBoundingClientRect();
        const c = b.left + b.width / 2;
        li.dataset.side = c < mid ? "l" : "r";
        if (Math.abs(c - mid) < bestDist) { bestDist = Math.abs(c - mid); best = li; }
      }
      if (best) best.dataset.side = "c";
    };
    let raf = 0;
    const onChange = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); };
    update();
    ul.addEventListener("scroll", onChange, { passive: true });
    window.addEventListener("resize", onChange);
    return () => {
      cancelAnimationFrame(raf);
      ul.removeEventListener("scroll", onChange);
      window.removeEventListener("resize", onChange);
    };
  }, []);

  return <ul ref={ref} className={s.rail}>{children}</ul>;
}
