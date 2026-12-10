"use client";

// Native <dialog> pieces for the admin (modern-web-guidance: ui-components/dialog).
// showModal() gives the inert page, focus containment, Esc and focus return for
// free, so there is no focus trap or Esc handler here.
//  - <Modal>: a titled window for bigger forms (add item, add category, photo search).
//  - useAsk(): promise-based replacements for window.confirm / window.prompt.
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";
import { btn, iconBtn, inputCls, labelCls } from "./kit";

const DIALOG_CLS =
  // !m-auto: a parent's space-y-* margin rule would otherwise pin the dialog to the top.
  "!m-auto max-h-[calc(100dvh-2rem)] w-[min(var(--w),calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-[28px] bg-surface-low p-0 text-on-surface shadow-2xl backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-scrim/40 open:motion-safe:animate-dialog-in";

// Sheet: a bottom sheet on phones, a full-height side sheet at md and up
// (it enters from the left edge, the end side in RTL).
const SHEET_CLS =
  "!m-0 fixed inset-x-0 bottom-0 top-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] bg-surface-low p-0 text-on-surface shadow-2xl backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-scrim/40 open:motion-safe:animate-sheet-up md:inset-y-0 md:end-0 md:start-auto md:h-[100dvh] md:max-h-none md:w-[min(32rem,100vw)] md:rounded-none md:rounded-s-[28px] md:open:motion-safe:animate-sheet-in";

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
  sheet = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
  /** Bottom sheet on phones, side sheet on desktop: for long editors. */
  sheet?: boolean;
}) {
  const ref = useShowModal();
  const titleId = useId();
  // React's autoFocus fires before showModal and is lost; focus the marked
  // field (data-autofocus) or the first field instead of the close button.
  // A sheet is for browsing an item first: no keyboard popping up on open.
  useEffect(() => {
    if (sheet) return;
    ref.current
      ?.querySelector<HTMLElement>("[data-autofocus], input:not([type=hidden]):not([type=file]), select, textarea")
      ?.focus();
  }, [ref, sheet]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className={sheet ? SHEET_CLS : DIALOG_CLS}
      style={{ "--w": width } as CSSProperties}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-surface-low px-5 pb-2 pt-4">
        <h1 id={titleId} className="min-w-0 font-display text-xl font-bold [overflow-wrap:anywhere]">
          {title}
        </h1>
        <button
          type="button"
          aria-label="إغلاق"
          onClick={() => ref.current?.close()}
          className={`-me-2 ${iconBtn}`}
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
    <div className="sticky bottom-0 flex flex-wrap gap-2 bg-surface-low px-5 pb-5 pt-3">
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
          <h1 id={titleId} className="font-display text-xl font-bold">
            {req.title}
          </h1>
          {req.body && (
            <p id={bodyId} className="text-sm leading-relaxed text-on-surface-variant">
              {req.body}
            </p>
          )}
          {req.kind === "form" &&
            req.fields.map((f, i) => (
              <div key={f.name}>
                <label htmlFor={`${titleId}-${f.name}`} className={labelCls}>
                  {f.label}
                  {f.optional && <span className="font-normal text-on-surface-variant"> (اختياري)</span>}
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
            <p id={errId} role="alert" className="text-sm font-semibold text-error">
              {err}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 px-5 pb-5 pt-1">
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
