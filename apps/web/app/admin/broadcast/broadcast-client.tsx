"use client";

import { useState } from "react";
import { segmentLabel } from "../_lib/segments";
import { BellIcon } from "@phosphor-icons/react/dist/ssr/Bell";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";

type Broadcast = {
  id: string;
  title: string;
  body: string;
  segment_filter: string[];
  recipient_count: number;
  delivered_count: number;
  failed_count: number;
  created_at: string;
};

const SEGMENTS = ["Champion", "Loyal", "New", "At-Risk", "Lost"];

const SEG_STYLE: Record<string, string> = {
  Champion: "bg-accent-container text-on-accent-container border-accent-line",
  Loyal: "bg-success-container text-on-success-container border-success-line",
  New: "bg-info-container text-on-info-container border-info-line",
  "At-Risk": "bg-warn-container text-on-warn-container border-warn-line",
  Lost: "bg-error-container text-on-error-container border-error-line",
};

export default function BroadcastClient({
  restaurantId,
  history: initialHistory,
  subscriberCount,
}: {
  restaurantId: string;
  history: Broadcast[];
  subscriberCount: number;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [selectedSegs, setSelectedSegs] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent: number; failed: number } | null>(null);
  const [history, setHistory] = useState(initialHistory);

  function toggleSeg(s: string) {
    setSelectedSegs((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  }

  async function send() {
    if (!title.trim() || !body.trim()) return;
    setSending(true);
    setResult(null);
    const res = await fetch("/api/admin/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurant_id: restaurantId,
        title: title.trim(),
        body: body.trim(),
        segments: Array.from(selectedSegs),
      }),
    });
    const data = await res.json();
    setSending(false);
    if (data.ok) {
      setResult({ sent: data.sent, failed: data.failed });
      setHistory((h) => [
        {
          id: crypto.randomUUID(),
          title: title.trim(),
          body: body.trim(),
          segment_filter: Array.from(selectedSegs),
          recipient_count: data.sent + data.failed,
          delivered_count: data.sent,
          failed_count: data.failed,
          created_at: new Date().toISOString(),
        },
        ...h,
      ]);
      setTitle("");
      setBody("");
      setSelectedSegs(new Set());
    }
  }

  return (
    <div className="space-y-6">
      {/* Composer */}
      <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-4 space-y-4">
        <h2 className="text-sm font-bold text-on-surface-variant">إرسال إشعار جديد</h2>

        <div className="flex flex-wrap gap-2">
          {SEGMENTS.map((s) => (
            <button
              key={s}
              onClick={() => toggleSeg(s)}
              className={`text-xs px-3 py-1.5 rounded-full border-2 font-bold transition-all ${
                selectedSegs.has(s)
                  ? SEG_STYLE[s]
                  : "bg-surface-lowest text-outline border-outline-variant hover:border-outline-variant"
              }`}
            >
              {segmentLabel(s)}
            </button>
          ))}
          <span className="text-[11px] text-outline self-center">
            {selectedSegs.size === 0 ? "كل العملاء" : `${selectedSegs.size} شرائح محددة`}
          </span>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="عنوان الإشعار"
          maxLength={60}
          className="w-full h-10 px-3 rounded-lg border border-outline-variant outline-none focus:border-info-line text-sm"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="نص الرسالة…"
          maxLength={200}
          rows={3}
          className="w-full px-3 py-2 rounded-lg border border-outline-variant outline-none focus:border-info-line text-sm resize-none"
        />

        {title.trim() && body.trim() && (
          <div className="bg-surface-low border border-outline-variant rounded-2xl p-3">
            <p className="text-[11px] text-outline mb-1">معاينة</p>
            <p className="text-sm font-bold text-on-surface">{title}</p>
            <p className="text-xs text-on-surface-variant mt-0.5">{body}</p>
          </div>
        )}

        {result && (
          <div className="bg-success-container border border-success-line rounded-lg px-3 py-2 text-sm text-on-success-container font-bold flex items-center gap-2">
            <CheckCircleIcon size={18} className="shrink-0 text-success" aria-hidden /> تم الإرسال: {result.sent} · فشل: {result.failed}
          </div>
        )}

        <button
          onClick={send}
          disabled={sending || !title.trim() || !body.trim()}
          className="inline-flex items-center gap-2 h-11 px-6 rounded-2xl bg-info text-white font-extrabold disabled:opacity-50 active:translate-y-px"
          style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}
        >
          {sending ? "جاري الإرسال..." : <><BellIcon size={18} aria-hidden /> إرسال</>}
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatCard label="مشتركين" value={String(subscriberCount)} />
        <StatCard label="إشعارات مرسلة" value={String(history.length)} />
        <StatCard
          label="آخر إرسال"
          value={
            history.length > 0
              ? new Date(history[0].created_at).toLocaleDateString("ar-SA", { timeZone: "Asia/Riyadh" })
              : "—"
          }
        />
      </div>

      {/* History */}
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-on-surface-variant">سجل الإرسال</h2>
        {history.length === 0 ? (
          <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-8 text-center">
            <p className="text-sm text-on-surface-variant">لم ترسل أي إشعارات بعد.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {history.map((b) => (
              <li key={b.id} className="bg-surface-lowest border border-outline-variant rounded-2xl p-3 flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-info-container border border-info-line flex items-center justify-center text-lg shrink-0">
                  <BellIcon size={20} className="text-info" aria-hidden />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-on-surface">{b.title}</div>
                  <div className="text-xs text-on-surface-variant mt-0.5">{b.body}</div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {b.segment_filter.length > 0 ? (
                      b.segment_filter.map((s) => (
                        <span key={s} className={`text-[10px] px-1.5 py-0.5 rounded-full border ${SEG_STYLE[s] ?? "bg-surface-container"}`}>
                          {segmentLabel(s)}
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full border bg-surface-container border-outline-variant">الكل</span>
                    )}
                  </div>
                </div>
                <div className="text-left shrink-0 text-[11px] text-on-surface-variant space-y-0.5">
                  <div><CheckIcon size={12} weight="bold" className="inline text-success" aria-hidden /> {b.delivered_count}</div>
                  {b.failed_count > 0 && <div className="text-error"><XIcon size={12} weight="bold" className="inline" aria-hidden /> {b.failed_count}</div>}
                  <div>{new Date(b.created_at).toLocaleDateString("ar-SA", { timeZone: "Asia/Riyadh" })}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface-lowest border border-outline-variant rounded-2xl px-4 py-3">
      <div className="text-xs text-on-surface-variant">{label}</div>
      <div className="text-2xl font-extrabold text-on-surface mt-1">{value}</div>
    </div>
  );
}
