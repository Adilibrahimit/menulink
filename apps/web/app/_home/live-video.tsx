"use client";

// A real clip that plays muted while on screen and pauses off screen, so the page feels alive
// without spending data on clips nobody is looking at. Reduced motion: poster + controls, no autoplay.
import { useEffect, useRef, useState } from "react";

export default function LiveVideo({ src, poster, label, className }: { src: string; poster: string; label: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const v = ref.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setStill(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.35 });
    io.observe(v);
    return () => io.disconnect();
  }, []);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      controls={still}
      aria-label={label}
      className={className}
    />
  );
}
