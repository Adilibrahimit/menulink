// Phone-side video prep for /admin/videos: trim + re-encode to the menu size (H.264, no audio) so only the
// small file is uploaded. Same settings as the 2026-12-12 iPhone test. Loaded on demand (import("./compress"))
// so mediabunny stays out of every other admin bundle.
import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } from "mediabunny";

const BITRATE = 1_500_000; // ≈ 3.9 MB for a 20 s clip, same as the shipped Inhale files

export async function compressVideo(
  file: File,
  o: { width: number; height: number; start: number; end: number; onProgress: (p: number) => void; signal: AbortSignal },
): Promise<Blob> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  try {
    const total = await input.computeDuration();
    const conv = await Conversion.init({
      input,
      output,
      tracks: "primary",
      video: { width: o.width, height: o.height, fit: "cover", codec: "avc", bitrate: BITRATE, frameRate: 30, forceTranscode: true },
      audio: { discard: true },
      trim: { start: Math.min(o.start, Math.max(0, total - 1)), end: Math.min(o.end, total) },
    });
    if (!conv.isValid) throw new Error("unsupported");
    conv.onProgress = (p) => o.onProgress(p);
    o.signal.addEventListener("abort", () => void conv.cancel(), { once: true });
    await conv.execute();
    const buf = output.target.buffer;
    if (!buf) throw new Error("empty");
    return new Blob([buf], { type: "video/mp4" });
  } finally {
    input.dispose();
  }
}

/** First-second still of the prepared clip, as the JPEG poster the menu shows before the video plays. */
// iOS may never fire loadeddata/seeked for a hidden element; fail instead of hanging the sheet at 100%.
const within = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, bad) => setTimeout(() => bad(new Error("poster")), ms))]);

export async function grabPoster(video: Blob, width: number, height: number): Promise<Blob> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  const url = URL.createObjectURL(video);
  try {
    await within(new Promise<void>((ok, bad) => {
      v.onloadeddata = () => ok();
      v.onerror = () => bad(new Error("poster"));
      v.src = url;
      v.play().then(() => v.pause()).catch(() => {}); // iOS loads frames only once playback is asked for
    }), 10_000);
    await within(new Promise<void>((ok) => {
      v.onseeked = () => ok();
      v.currentTime = Number.isFinite(v.duration) ? Math.min(0.5, v.duration / 2) : 0;
    }), 10_000);
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    c.getContext("2d")!.drawImage(v, 0, 0, width, height);
    return await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("poster"))), "image/jpeg", 0.82));
  } finally {
    v.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
