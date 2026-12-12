"use client";

// /admin/videos editor (add-on video_studio, migration 0094). Every change saves a DRAFT; the menu keeps
// showing the published set until the owner previews and presses publish. One step of undo after publish.
// Videos are trimmed and re-encoded on the phone (./compress) so only the small file is uploaded.
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase-browser";
import { VIDEO_BUCKET, videoUrl, type VideoConfig, type VideoSlot } from "@/lib/menu-videos";
import { Modal, ModalActions, useAsk } from "../_ui/dialog";
import { btn, Card, inputCls, labelCls, Notice, Switch } from "../_ui/kit";
import { PlayIcon } from "@phosphor-icons/react/dist/ssr/Play";
import { PlusIcon } from "@phosphor-icons/react/dist/ssr/Plus";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ArrowCounterClockwise";
import { UploadSimpleIcon } from "@phosphor-icons/react/dist/ssr/UploadSimple";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";

export type LinkGroup = { slug: string; name: string; items: { slug: string; name: string }[] };

// Menu sizes: the same as the design's own files (hero 720×1280, reel 720×900).
const SIZE = { hero: { w: 720, h: 1280, max: 15 }, clip: { w: 720, h: 900, max: 20 } };
const MAX_BYTES = 12 * 1024 * 1024; // bucket limit (0094)

// jsonb hands keys back in its own order, so compare with sorted keys.
const stable = (x: unknown) =>
  JSON.stringify(x, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  );
const filesOf = (c: VideoConfig | null | undefined) =>
  [c?.hero, ...(c?.reel ?? [])].flatMap((s) => (s ? [s.video, s.poster].filter((p): p is string => !!p) : []));
const secs = (n: number) => `${Math.round(n * 10) / 10} ث`;
const megs = (n: number) => `${(n / 1048576).toFixed(1)} ميجا`;

type Row = { draft: VideoConfig | null; live: VideoConfig | null; previous: VideoConfig | null };
type Editing = { hero: true } | { hero: false; index: number | null }; // index null = new clip

export default function VideoEditor({
  restaurantId,
  slug,
  assets,
  hasHero,
  initial,
  published: initialPublished,
  canUndo: initialCanUndo,
  defaults,
  maxClips,
  groups,
}: {
  restaurantId: string;
  slug: string;
  assets: string;
  hasHero: boolean;
  initial: VideoConfig;
  published: VideoConfig;
  canUndo: boolean;
  defaults: VideoConfig; // the design's own videos
  maxClips: number;
  groups: LinkGroup[];
}) {
  const [sb] = useState(createClient);
  const ask = useAsk();
  const [cfg, setCfg] = useState(initial);
  const [published, setPublished] = useState(initialPublished);
  const [canUndo, setCanUndo] = useState(initialCanUndo);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [previewKey, setPreviewKey] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();

  const dirty = stable(cfg) !== stable(published);
  const original = stable(cfg) === stable(defaults);
  const reel = cfg.reel ?? [];

  function notify(ok: boolean, text: string) {
    setToast({ ok, text });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ok ? 3000 : 6000);
  }

  async function saveDraft(next: VideoConfig): Promise<boolean> {
    const { error } = await sb.rpc("save_menu_videos_draft", { p_restaurant_id: restaurantId, p_draft: next });
    if (error) {
      notify(false, "ما انحفظ التعديل. حاول مرة ثانية.");
      return false;
    }
    setCfg(next);
    return true;
  }

  // After publish / undo: take the server's state, then delete uploads that no version points at any more
  // (replaced clips, uploads whose save failed). The bucket has no update policy, so files are never reused.
  async function refreshAndSweep() {
    const { data } = await sb.from("restaurant_videos").select("draft, live, previous").eq("restaurant_id", restaurantId).maybeSingle();
    const row = data as Row | null;
    if (!row) return;
    if (row.draft) setCfg(row.draft);
    if (row.live) setPublished(row.live);
    setCanUndo(!!row.previous);
    const keep = new Set([...filesOf(row.draft), ...filesOf(row.live), ...filesOf(row.previous)]);
    const { data: objs } = await sb.storage.from(VIDEO_BUCKET).list(restaurantId, { limit: 1000 });
    const stale = (objs ?? []).map((o) => `${restaurantId}/${o.name}`).filter((p) => !keep.has(p));
    if (stale.length) await sb.storage.from(VIDEO_BUCKET).remove(stale);
  }

  async function publish() {
    setBusy(true);
    const { error } = await sb.rpc("publish_menu_videos", { p_restaurant_id: restaurantId });
    if (error) notify(false, "ما تم النشر. حاول مرة ثانية.");
    else {
      await refreshAndSweep();
      notify(true, "وصلت الفيديوهات الجديدة للعملاء");
    }
    setBusy(false);
  }

  async function undo() {
    const ok = await ask.confirm({
      title: "ترجع النشر السابق؟",
      body: "المنيو يرجع للفيديوهات اللي كانت قبل آخر نشر، والتعديلات اللي ما انتشرت تنحذف.",
      confirmLabel: "رجّع",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    const { error } = await sb.rpc("undo_menu_videos", { p_restaurant_id: restaurantId });
    if (error) notify(false, "ما تم الرجوع. حاول مرة ثانية.");
    else {
      await refreshAndSweep();
      notify(true, "رجعت الفيديوهات السابقة");
    }
    setBusy(false);
  }

  async function removeClip(index: number) {
    const ok = await ask.confirm({
      title: "تحذف المقطع؟",
      body: "ينحذف من المسودة. العملاء يشوفونه لين تنشر.",
      confirmLabel: "احذف",
      danger: true,
    });
    if (!ok) return false;
    return saveDraft({ ...cfg, reel: reel.filter((_, i) => i !== index) });
  }

  const nameOf = (s: VideoSlot) => {
    if (s.item) for (const g of groups) for (const it of g.items) if (it.slug === s.item) return it.name;
    if (s.section) return groups.find((g) => g.slug === s.section)?.name;
    return undefined;
  };
  const posterOf = (s: VideoSlot | null | undefined, hero: boolean) =>
    s?.poster ? videoUrl(s.poster) : hero ? `${assets}/hero-poster.jpg` : `${assets}/reel/${s?.clip}.webp`;

  const thumb = (src: string, hero: boolean) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`${hero ? "h-24 w-[54px]" : "h-20 w-16"} shrink-0 rounded-xl bg-surface-high object-cover`} />
  );

  return (
    <div className="space-y-6">
      {/* Status + the two actions that touch what customers see. */}
      <Card>
        <div className="space-y-4">
          {dirty ? (
            <Notice tone="warn" title="عندك تعديلات ما وصلت للعملاء">
              شاهدها في المعاينة، وإذا عجبتك اضغط نشر.
            </Notice>
          ) : (
            <p className="text-sm leading-relaxed text-on-surface-variant">اللي تشوفه تحت هو اللي يشوفه العملاء الحين.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setPreviewKey(Date.now())} className={btn("secondary")}>
              <PlayIcon size={18} aria-hidden />
              معاينة
            </button>
            <button type="button" onClick={publish} disabled={!dirty || busy} className={btn("primary")}>
              {busy ? "لحظة…" : "نشر للعملاء"}
            </button>
            {canUndo && (
              <button type="button" onClick={undo} disabled={busy} className={btn("ghost")}>
                <ArrowCounterClockwiseIcon size={18} aria-hidden />
                رجّع النشر السابق
              </button>
            )}
          </div>
          {/* Both only change the draft: nothing reaches customers until publish. */}
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {dirty && (
              <button type="button" onClick={() => saveDraft(published)} disabled={busy} className="h-12 text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-40">
                تجاهل التعديلات
              </button>
            )}
            {!original && (
              <button type="button" onClick={() => saveDraft(defaults)} disabled={busy} className="h-12 text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-40">
                رجّع الفيديوهات الأصلية
              </button>
            )}
          </div>
        </div>
      </Card>

      {hasHero && (
        <Card title="فيديو الواجهة">
          <button
            type="button"
            onClick={() => setEditing({ hero: true })}
            className="-m-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-2xl p-2 text-start transition hover:bg-on-surface/[0.04] active:bg-on-surface/[0.08]"
          >
            {thumb(posterOf(cfg.hero, true), true)}
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-on-surface">{cfg.hero?.video ? "فيديو جديد" : "الفيديو الأصلي"}</span>
              <span className="block text-sm leading-relaxed text-on-surface-variant">
                أول شي يشوفه العميل. حتى {SIZE.hero.max} ثانية.
              </span>
            </span>
            <span className={btn("secondary", "sm")}>تغيير</span>
          </button>
        </Card>
      )}

      <Card
        title="مقاطع المنيو"
        action={<span className="text-sm tabular-nums text-on-surface-variant">{reel.length} من {maxClips}</span>}
      >
        <ul className="space-y-2">
          {reel.map((s, i) => {
            const title = s.ar || nameOf(s) || "مقطع";
            return (
              <li key={`${s.clip ?? s.video}-${i}`} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing({ hero: false, index: i })}
                  aria-label={`تعديل: ${title}`}
                  className={`flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 text-start transition hover:bg-on-surface/[0.04] active:bg-on-surface/[0.08] ${s.hidden ? "opacity-50" : ""}`}
                >
                  {thumb(posterOf(s, false), false)}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-on-surface">{title}</span>
                    <span className="block truncate text-sm text-on-surface-variant">
                      {s.hidden ? "مخفي" : s.video ? "فيديو جديد" : "الفيديو الأصلي"}
                      {nameOf(s) && ` · ${nameOf(s)}`}
                    </span>
                  </span>
                </button>
                <Switch
                  checked={!s.hidden}
                  onChange={() => saveDraft({ ...cfg, reel: reel.map((r, j) => (j === i ? { ...r, hidden: !r.hidden || undefined } : r)) })}
                  label={`ظاهر للعملاء: ${title}`}
                />
              </li>
            );
          })}
        </ul>
        <div className="mt-4">
          {reel.length < maxClips ? (
            <button type="button" onClick={() => setEditing({ hero: false, index: null })} className={btn("tonal")}>
              <PlusIcon size={18} aria-hidden />
              إضافة مقطع
            </button>
          ) : (
            <p className="text-sm leading-relaxed text-on-surface-variant">
              وصلت للحد ({maxClips} مقاطع). تبغى مقاطع أكثر أو مكان جديد للفيديو؟ تواصل معنا.
            </p>
          )}
        </div>
      </Card>

      {editing && (
        <SlotSheet
          key={editing.hero ? "hero" : editing.index ?? "new"}
          restaurantId={restaurantId}
          hero={editing.hero}
          slot={editing.hero ? cfg.hero : editing.index === null ? null : reel[editing.index]}
          groups={groups}
          onSave={(s) =>
            saveDraft(
              editing.hero
                ? { ...cfg, hero: s }
                : { ...cfg, reel: editing.index === null ? [...reel, s] : reel.map((r, j) => (j === editing.index ? s : r)) },
            )
          }
          onRemove={!editing.hero && editing.index !== null ? () => removeClip(editing.index!) : undefined}
          onClose={() => setEditing(null)}
        />
      )}

      {previewKey !== null && (
        <Modal title="معاينة المنيو" width="26rem" onClose={() => setPreviewKey(null)}>
          <div className="px-5 pb-5">
            <p className="mb-3 text-sm text-on-surface-variant">هذي المسودة. العملاء ما يشوفونها لين تنشر.</p>
            <iframe
              key={previewKey}
              src={`/m/${slug}?preview=videos&t=${previewKey}`}
              title="معاينة المنيو"
              className="h-[70dvh] w-full rounded-2xl bg-surface-high"
            />
          </div>
        </Modal>
      )}

      {ask.ui}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(10rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 md:bottom-24 lg:bottom-6">
        {toast && (
          <p
            role={toast.ok ? "status" : "alert"}
            className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${
              toast.ok ? "bg-on-surface text-surface" : "bg-error text-on-primary"
            }`}
          >
            {toast.text}
            <button type="button" onClick={() => setToast(null)} aria-label="إغلاق التنبيه" className="-me-1 rounded-full p-1.5 hover:bg-surface/10">
              <XIcon size={16} aria-hidden />
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

// ---- one slot: pick → trim → prepare → caption/link → save ---------------------------------------------

function SlotSheet({
  restaurantId,
  hero,
  slot,
  groups,
  onSave,
  onRemove,
  onClose,
}: {
  restaurantId: string;
  hero: boolean;
  slot: VideoSlot | null | undefined;
  groups: LinkGroup[];
  onSave: (s: VideoSlot) => Promise<boolean>;
  onRemove?: () => Promise<boolean>;
  onClose: () => void;
}) {
  const size = hero ? SIZE.hero : SIZE.clip;
  const [sb] = useState(createClient);
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [dur, setDur] = useState(0);
  const [start, setStart] = useState(0);
  const [pct, setPct] = useState<number | null>(null); // set = preparing
  const [out, setOut] = useState<{ video: Blob; poster: Blob; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [ar, setAr] = useState(slot?.ar ?? "");
  const [en, setEn] = useState(slot?.en ?? "");
  const [link, setLink] = useState(slot?.item ? `i:${slot.item}` : slot?.section ? `s:${slot.section}` : "");
  const abort = useRef<AbortController | null>(null);
  const srcVideo = useRef<HTMLVideoElement>(null);
  const [supported] = useState(() => typeof window !== "undefined" && "VideoEncoder" in window && "VideoDecoder" in window);

  const len = dur ? Math.min(size.max, dur) : size.max; // no duration yet: compress clamps to the real one
  const maxStart = Math.max(0, dur - len);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => () => { if (out) URL.revokeObjectURL(out.url); }, [out]);
  useEffect(() => () => abort.current?.abort(), []);

  function pick(f: File | undefined) {
    if (!f) return;
    abort.current?.abort();
    setFile(f);
    setSrc(URL.createObjectURL(f));
    setDur(0);
    setStart(0);
    setOut(null);
    setPct(null);
    setErr("");
  }

  async function prepare() {
    if (!file) return;
    setErr("");
    setOut(null);
    setPct(0);
    const ac = new AbortController();
    abort.current = ac;
    try {
      const { compressVideo, grabPoster } = await import("./compress");
      const video = await compressVideo(file, { width: size.w, height: size.h, start, end: start + len, onProgress: setPct, signal: ac.signal });
      if (video.size > MAX_BYTES) throw new Error("big");
      const poster = await grabPoster(video, size.w, size.h);
      if (ac.signal.aborted) return;
      setOut({ video, poster, url: URL.createObjectURL(video) });
    } catch (e) {
      if (!ac.signal.aborted)
        setErr(
          e instanceof Error && e.message === "big"
            ? "الفيديو طلع كبير بعد التجهيز. اختر مقطع أقصر."
            : "ما قدرنا نجهّز هذا الفيديو. جرّب فيديو ثاني، أو صوّر من جديد.",
        );
    } finally {
      if (abort.current === ac) setPct(null);
    }
  }

  async function save() {
    if (!hero && !link) return setErr("اختر وين يودّي المقطع: قسم أو صنف.");
    setErr("");
    setSaving(true);
    let media: VideoSlot = slot ? { clip: slot.clip, video: slot.video, poster: slot.poster } : {};
    if (out) {
      const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const v = `${restaurantId}/${name}.mp4`;
      const p = `${restaurantId}/${name}.jpg`;
      const bucket = sb.storage.from(VIDEO_BUCKET);
      const opts = { cacheControl: "31536000", upsert: false };
      const up = await bucket.upload(v, out.video, { ...opts, contentType: "video/mp4" });
      const up2 = up.error ? up : await bucket.upload(p, out.poster, { ...opts, contentType: "image/jpeg" });
      if (up2.error) {
        setSaving(false);
        return setErr("ما اكتمل الرفع. تأكد من الإنترنت وحاول مرة ثانية.");
      }
      media = { video: v, poster: p };
    }
    const next: VideoSlot = hero
      ? media
      : {
          ...media,
          ar: ar.trim() || undefined,
          en: en.trim() || undefined,
          item: link.startsWith("i:") ? link.slice(2) : undefined,
          section: link.startsWith("s:") ? link.slice(2) : undefined,
          hidden: slot?.hidden || undefined,
        };
    const ok = await onSave(next);
    setSaving(false);
    if (ok) onClose();
    else setErr("ما انحفظ التعديل. حاول مرة ثانية.");
  }

  const working = pct !== null;
  const canSave = !working && !saving && (hero ? !!out : !!slot || !!out);

  return (
    <Modal sheet title={hero ? "فيديو الواجهة" : slot ? "تعديل المقطع" : "مقطع جديد"} onClose={onClose}>
      <div className="space-y-5 px-5 pb-4">
        {!supported ? (
          <Notice tone="error" title="هذا المتصفح ما يدعم تجهيز الفيديو">
            حدّث نظام الجوال، أو افتح الصفحة من Safari أو Chrome محدّث. تقدر تعدّل النص والرابط بدون فيديو جديد.
          </Notice>
        ) : (
          <div className="space-y-3">
            <label
              className={`${btn(file ? "secondary" : "tonal")} cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${working || saving ? "pointer-events-none opacity-40" : ""}`}
            >
              <UploadSimpleIcon size={18} aria-hidden />
              {file ? "اختر فيديو ثاني" : "اختر فيديو"}
              <input
                type="file"
                accept="video/*"
                className="sr-only"
                disabled={working || saving}
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <p className="text-sm leading-relaxed text-on-surface-variant">
              أي فيديو من الجوال، حتى لو كان كبير. نقصّه على {size.max} ثانية ونصغّره هنا في الجوال قبل الرفع، والصوت ينشال.
            </p>
          </div>
        )}

        {src && !out && (
          <div className="space-y-3">
            <video
              ref={srcVideo}
              src={src}
              muted
              playsInline
              controls
              preload="metadata"
              onLoadedMetadata={(e) => setDur(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (dur > len && v.currentTime > start + len) v.currentTime = start;
              }}
              onError={() => setErr("المتصفح ما قدر يقرأ هذا الفيديو. جرّب فيديو ثاني.")}
              className="mx-auto max-h-[45dvh] rounded-2xl bg-on-surface"
            />
            {dur > 0 && (
              <div>
                {maxStart > 0 ? (
                  <>
                    <label htmlFor="vs-start" className={labelCls}>
                      المقطع من {secs(start)} إلى {secs(start + len)}
                    </label>
                    <input
                      id="vs-start"
                      type="range"
                      min={0}
                      max={maxStart}
                      step={0.1}
                      value={start}
                      disabled={working}
                      onChange={(e) => {
                        const s = Number(e.target.value);
                        setStart(s);
                        if (srcVideo.current) srcVideo.current.currentTime = s;
                      }}
                      className="h-12 w-full accent-primary"
                    />
                    <p className="text-sm text-on-surface-variant">حرّك لاختيار البداية. الفيديو {secs(dur)}، ونأخذ منه {secs(len)}.</p>
                  </>
                ) : (
                  <p className="text-sm text-on-surface-variant">الفيديو كامل ({secs(dur)}).</p>
                )}
              </div>
            )}
            {working ? (
              <div className="space-y-2" role="status">
                <div className="h-2 overflow-hidden rounded-full bg-surface-high">
                  <div
                    className="h-full origin-right bg-primary transition-transform duration-200 ease-out"
                    style={{ transform: `scaleX(${pct})` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 text-sm text-on-surface-variant">
                  <span>نجهّز الفيديو… {Math.round((pct ?? 0) * 100)}٪ (خل الصفحة مفتوحة)</span>
                  <button type="button" onClick={() => abort.current?.abort()} className={btn("ghost", "sm")}>
                    إلغاء
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={prepare} className={btn("primary")}>
                تجهيز المقطع
              </button>
            )}
          </div>
        )}

        {out && (
          <div className="space-y-2">
            <video src={out.url} muted playsInline autoPlay loop className="mx-auto max-h-[45dvh] rounded-2xl bg-on-surface" />
            <p className="text-center text-sm text-on-surface-variant">
              جاهز: {megs(out.video.size)} بدل {megs(file?.size ?? 0)}.
            </p>
          </div>
        )}

        {!hero && (
          <>
            <div>
              <label htmlFor="vs-link" className={labelCls}>
                لما العميل يضغط المقطع، يروح إلى
              </label>
              <select id="vs-link" value={link} onChange={(e) => setLink(e.target.value)} className={inputCls}>
                <option value="">اختر قسم أو صنف</option>
                {groups.map((g) => (
                  <optgroup key={g.slug} label={g.name}>
                    <option value={`s:${g.slug}`}>قسم {g.name} كامل</option>
                    {g.items.map((it) => (
                      <option key={it.slug} value={`i:${it.slug}`}>
                        {it.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="vs-ar" className={labelCls}>
                العنوان على المقطع <span className="font-normal text-on-surface-variant">(اختياري)</span>
              </label>
              <input id="vs-ar" value={ar} maxLength={60} onChange={(e) => setAr(e.target.value)} placeholder="يطلع اسم القسم أو الصنف إذا تركته فاضي" className={inputCls} />
            </div>
            <div>
              <label htmlFor="vs-en" className={labelCls}>
                العنوان بالإنجليزي <span className="font-normal text-on-surface-variant">(اختياري)</span>
              </label>
              <input id="vs-en" dir="ltr" value={en} maxLength={60} onChange={(e) => setEn(e.target.value)} className={inputCls} />
            </div>
          </>
        )}

        {err && (
          <p role="alert" className="text-sm font-semibold text-error">
            {err}
          </p>
        )}
      </div>
      <ModalActions>
        <button type="button" onClick={save} disabled={!canSave} className={btn("primary")}>
          {saving ? "نحفظ…" : "حفظ في المسودة"}
        </button>
        {onRemove && (
          <button
            type="button"
            disabled={working || saving}
            onClick={async () => {
              if (await onRemove()) onClose();
            }}
            className={btn("danger")}
          >
            حذف المقطع
          </button>
        )}
      </ModalActions>
    </Modal>
  );
}
