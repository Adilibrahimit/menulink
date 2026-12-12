"use client";

// A real clip that plays muted while on screen and pauses off screen, so the page feels alive
// without spending data on clips nobody is looking at. The tile is a button: tap to pause or play
// (WCAG 2.2.2). Reduced motion: shows the poster and plays only when tapped.
import { useEffect, useRef, useState } from "react";
import { PauseIcon } from "@phosphor-icons/react/dist/ssr/Pause";
import { PlayIcon } from "@phosphor-icons/react/dist/ssr/Play";
import s from "./home.module.css";

export default function LiveVideo({ src, poster, label }: { src: string; poster: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const userPaused = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const v = ref.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) userPaused.current = true;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !userPaused.current) v.play().catch(() => {});
      else if (!e.isIntersecting) v.pause();
    }, { threshold: 0.35 });
    io.observe(v);
    return () => io.disconnect();
  }, []);

  const toggle = () => {
    const v = ref.current!;
    if (v.paused) { userPaused.current = false; v.play().catch(() => {}); }
    else { userPaused.current = true; v.pause(); }
  };

  return (
    <button type="button" onClick={toggle} aria-pressed={playing} aria-label={`${label}: ${playing ? "إيقاف" : "تشغيل"}`} className={s.tileBtn}>
      <video
        ref={ref}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        aria-hidden
      />
      <span className={s.tileHint} aria-hidden>{playing ? <PauseIcon size={12} weight="fill" /> : <PlayIcon size={12} weight="fill" />}</span>
    </button>
  );
}
