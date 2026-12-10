"use client";

// Native <dialog> pieces for the admin (modern-web-guidance: ui-components/dialog).
// showModal() gives the inert page, focus containment, Esc and focus return for
// free, so there is no focus trap or Esc handler here.
//  - <Modal>: a titled window for bigger forms (add item, add category, photo search).
//  - useAsk(): promise-based replacements for window.confirm / window.prompt.
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";
import { btn, inputCls, labelCls } from "./kit";

const DIALOG_CLS =
  // !m-auto: a parent's space-y-* margin rule would otherwise pin the dialog to the top.
  "!m-auto max-h-[calc(100dvh-2rem)] w-[min(var(--w),calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-xl border border-brand-line bg-white p-0 text-brand-ink shadow-xl backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-neutral-950/40 open:motion-safe:animate-dialog-in";

/**
 * Open as a modal on mount. Guarded because React dev runs effects twice.
 * Parents usually close a dialog by unmounting it, which skips the browser's
 * own focus return, so focus goes back to the opener here. The cleanup runs
 * after the dialog has left the DOM, when the page is no longer inert.
 */
function useShowModal() {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    opener.current ??= document.activeElement;
    if (!d.open) d.showModal();
    return () => {
      if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus();
    };
  }, []);
  return ref;
}

export function Modal({
  title,
  onClose,
  children,
  width = "28rem",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  const ref = useShowModal();
  const titleId = useId();
  // React's autoFocus fires before showModal and is lost; focus the marked
  // field (data-autofocus) or the first field instead of the close button.
  useEffect(() => {
    ref.current
      ?.querySelector<HTMLElement>("[data-autofocus], input:not([type=hidden]):not([type=file]), select, textarea")
      ?.focus();
  }, [ref]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className={DIALOG_CLS}
      style={{ "--w": width } as CSSProperties}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-brand-line bg-white px-5 py-3">
        <h1 id={titleId} className="font-display text-lg font-bold">
          {title}
        </h1>
        <button
          type="button"
          aria-label="إغلاق"
          onClick={() => ref.current?.close()}
          className="-me-2 inline-flex h-11 w-11 items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-100 active:translate-y-px"
        >
          <XIcon size={20} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  );
}

/** Sticky action row for the bottom of a Modal form. Primary action first (it sits on the right in RTL). */
export function ModalActions({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-brand-line bg-neutral-50 px-5 py-3">
      {children}
    </div>
  );
}

// ---- useAsk -----------------------------------------------------------------

export type AskField = {
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  type?: "text" | "number";
  dir?: "rtl" | "ltr";
  optional?: boolean;
};

type ConfirmOpts = { title: string; body?: string; confirmLabel: string; danger?: boolean };
type FormOpts = {
  title: string;
  body?: string;
  fields: AskField[];
  submitLabel: string;
  /** Return an Arabic error to keep the dialog open, or null to accept. */
  validate?: (values: Record<string, string>) => string | null;
};

type Req =
  | ({ kind: "confirm"; resolve: (ok: boolean) => void } & ConfirmOpts)
  | ({ kind: "form"; resolve: (values: Record<string, string> | null) => void } & FormOpts);

export function useAsk() {
  const [req, setReq] = useState<(Req & { id: number }) | null>(null);
  // A fresh key per request: a confirm followed straight away by another ask
  // must not reuse the previous (already settled) dialog instance.
  const seq = useRef(0);
  const confirm = useCallback(
    (o: ConfirmOpts) =>
      new Promise<boolean>((resolve) => setReq({ kind: "confirm", resolve, ...o, id: ++seq.current })),
    []
  );
  const form = useCallback(
    (o: FormOpts) =>
      new Promise<Record<string, string> | null>((resolve) =>
        setReq({ kind: "form", resolve, ...o, id: ++seq.current })
      ),
    []
  );
  const ui = req ? <AskDialog key={req.id} req={req} onDone={() => setReq(null)} /> : null;
  return { confirm, form, ui };
}

function AskDialog({ req, onDone }: { req: Req; onDone: () => void }) {
  const ref = useShowModal();
  const titleId = useId();
  const bodyId = useId();
  const errId = useId();
  const firstField = useRef<HTMLInputElement>(null);
  const cancelBtn = useRef<HTMLButtonElement>(null);
  const submitBtn = useRef<HTMLButtonElement>(null);
  const settled = useRef(false);
  const [err, setErr] = useState<string | null>(null);

  // Initial focus: the first field, or the safe button on a destructive confirm.
  useEffect(() => {
    if (req.kind === "form") {
      firstField.current?.focus();
      firstField.current?.select();
    } else (req.danger ? cancelBtn : submitBtn).current?.focus();
  }, [req]);

  function settle(value: boolean | Record<string, string> | null) {
    if (settled.current) return;
    settled.current = true;
    if (req.kind === "confirm") req.resolve(value === true);
    else req.resolve(value && typeof value === "object" ? value : null);
    ref.current?.close();
    onDone();
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (req.kind === "confirm") return settle(true);
    const fd = new FormData(e.currentTarget);
    const values = Object.fromEntries(req.fields.map((f) => [f.name, String(fd.get(f.name) ?? "").trim()]));
    const missing = req.fields.find((f) => !f.optional && !values[f.name]);
    if (missing) return setErr(`${missing.label}: مطلوب`);
    const problem = req.validate?.(values) ?? null;
    if (problem) return setErr(problem);
    settle(values);
  }

  const submitLabel = req.kind === "confirm" ? req.confirmLabel : req.submitLabel;
  const danger = req.kind === "confirm" && req.danger;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={req.body ? bodyId : undefined}
      // Esc or the back gesture: settle as "cancelled".
      onClose={() => settle(null)}
      className={DIALOG_CLS}
      style={{ "--w": "26rem" } as CSSProperties}
    >
      <form onSubmit={submit} noValidate>
        <div className="space-y-4 p-5">
          <h1 id={titleId} className="font-display text-lg font-bold">
            {req.title}
          </h1>
          {req.body && (
            <p id={bodyId} className="text-sm leading-relaxed text-brand-muted">
              {req.body}
            </p>
          )}
          {req.kind === "form" &&
            req.fields.map((f, i) => (
              <div key={f.name}>
                <label htmlFor={`${titleId}-${f.name}`} className={labelCls}>
                  {f.label}
                  {f.optional && <span className="font-normal text-brand-muted"> (اختياري)</span>}
                </label>
                <input
                  ref={i === 0 ? firstField : undefined}
                  id={`${titleId}-${f.name}`}
                  name={f.name}
                  type={f.type === "number" ? "number" : "text"}
                  inputMode={f.type === "number" ? "decimal" : undefined}
                  step={f.type === "number" ? "any" : undefined}
                  min={f.type === "number" ? 0 : undefined}
                  dir={f.dir ?? (f.type === "number" ? "ltr" : "rtl")}
                  defaultValue={f.defaultValue}
                  placeholder={f.placeholder}
                  aria-invalid={err ? true : undefined}
                  aria-describedby={err ? errId : undefined}
                  className={inputCls}
                />
              </div>
            ))}
          {err && (
            <p id={errId} role="alert" className="text-sm font-semibold text-red-700">
              {err}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-brand-line bg-neutral-50 px-5 py-3">
          <button ref={submitBtn} type="submit" className={btn(danger ? "danger" : "primary")}>
            {submitLabel}
          </button>
          <button ref={cancelBtn} type="button" onClick={() => settle(null)} className={btn("secondary")}>
            إلغاء
          </button>
        </div>
      </form>
    </dialog>
  );
}
