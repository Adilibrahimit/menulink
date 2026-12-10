"use client";

import { useState } from "react";
import { Modal } from "../_ui/dialog";
import { Skeleton, btn, inputCls } from "../_ui/kit";

type Result = {
  id: string;
  thumb: string;
  full: string;
  alt: string;
  photographer: string;
  profileUrl: string;
};

export default function UnsplashPicker({
  onPick,
  onClose,
}: {
  onPick: (url: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function search() {
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setFailed(false);
    setResults([]);
    try {
      const res = await fetch(`/api/admin/unsplash/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setResults(data.results ?? []);
    } catch (e) {
      console.error(e);
      setFailed(true);
    }
    setLoading(false);
  }

  async function pick(r: Result) {
    setDownloading(r.id);
    onPick(r.full);
  }

  return (
    <Modal title="ابحث عن صورة" onClose={onClose} width="36rem">
      <div className="space-y-4 p-5">
        <form onSubmit={(e) => { e.preventDefault(); search(); }} className="flex gap-2">
          <label htmlFor="unsplash-q" className="sr-only">اسم الصنف</label>
          <input
            id="unsplash-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="مثال: كبسة، دجاج مشوي، برجر"
            className={`${inputCls} min-w-0 flex-1`}
            data-autofocus
          />
          <button type="submit" disabled={loading || !query.trim()} className={btn("primary")}>
            بحث
          </button>
        </form>

        <div aria-busy={loading}>
          {loading && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="aspect-square rounded-lg" />
              ))}
            </div>
          )}
          {!loading && failed && (
            <p role="alert" className="py-6 text-center text-sm font-semibold text-error">
              تعذّر البحث الآن. حاول مرة ثانية بعد قليل.
            </p>
          )}
          {!loading && !failed && results.length === 0 && (
            <p className="py-6 text-center text-sm text-on-surface-variant">اكتب اسم الصنف واضغط بحث.</p>
          )}
          {results.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {results.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => pick(r)}
                  disabled={downloading !== null}
                  className="relative aspect-square overflow-hidden rounded-lg border-2 border-transparent transition-colors hover:border-primary disabled:opacity-60"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.thumb} alt={r.alt} className="h-full w-full object-cover" />
                  {downloading === r.id && (
                    <div className="absolute inset-0 flex items-center justify-center bg-surface-lowest/80 text-sm font-bold text-on-surface">
                      جاري التحميل…
                    </div>
                  )}
                  <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-scrim/70 to-transparent p-1.5 pt-4 text-start text-xs text-white" dir="ltr">
                    {r.photographer}
                  </span>
                </button>
              ))}
            </div>
          )}
          {results.length > 0 && (
            <p className="mt-3 text-center text-xs text-on-surface-variant">صور من Unsplash، مجانية للاستخدام التجاري.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
