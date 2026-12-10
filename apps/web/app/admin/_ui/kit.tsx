// Tenant-admin UI kit. DESIGN.md §2 + §4 is the source: cream canvas, white
// rounded-xl cards, one red accent, Tajawal headings, Cairo body, no emoji.
// Server-safe on purpose (no hooks) so every page can use it.
import type { ReactNode } from "react";
import { InfoIcon } from "@phosphor-icons/react/dist/ssr/Info";
import { WarningIcon } from "@phosphor-icons/react/dist/ssr/Warning";
import { WarningOctagonIcon } from "@phosphor-icons/react/dist/ssr/WarningOctagon";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT: Record<Variant, string> = {
  primary: "bg-brand-primary text-white hover:opacity-90",
  secondary: "border border-neutral-300 bg-white text-brand-ink hover:bg-neutral-50",
  ghost: "bg-neutral-100 text-neutral-700 hover:bg-neutral-200",
  danger: "bg-red-50 text-red-700 hover:bg-red-100",
};

/** Class string for a <button> or a <Link> that should look like one. */
export function btn(variant: Variant = "secondary", size: "md" | "sm" = "md") {
  const s = size === "sm" ? "h-9 px-3" : "h-11 px-4";
  return `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition active:translate-y-px disabled:pointer-events-none disabled:opacity-50 ${s} ${VARIANT[variant]}`;
}

/** Form controls: label above, 16px text so iOS does not zoom on focus. */
export const labelCls = "mb-1.5 block text-sm font-semibold text-brand-ink";
export const inputCls =
  "w-full h-11 rounded-md border border-neutral-300 bg-white px-3 text-base text-brand-ink outline-none placeholder:text-neutral-400 focus:border-brand-primary";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-brand-ink [overflow-wrap:anywhere]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-brand-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-brand-line bg-white ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-brand-line px-4 py-3">
          <h2 className="font-display text-base font-bold text-brand-ink">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-xl border border-brand-line bg-white p-4">
      <div className="text-sm text-brand-muted">{label}</div>
      <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-brand-ink">{value}</div>
      {hint && <div className="mt-1 text-xs leading-relaxed text-brand-muted">{hint}</div>}
    </div>
  );
}

const NOTICE = {
  info: { cls: "border-brand-line bg-white text-brand-ink", Icon: InfoIcon },
  warn: { cls: "border-amber-200 bg-amber-50 text-amber-900", Icon: WarningIcon },
  error: { cls: "border-red-200 bg-red-50 text-red-900", Icon: WarningOctagonIcon },
};

export function Notice({
  tone = "info",
  title,
  children,
}: {
  tone?: keyof typeof NOTICE;
  title?: string;
  children?: ReactNode;
}) {
  const { cls, Icon } = NOTICE[tone];
  return (
    <div role={tone === "error" ? "alert" : undefined} className={`flex gap-3 rounded-xl border p-4 text-sm ${cls}`}>
      <Icon size={20} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0 leading-relaxed">
        {title && <div className="font-bold">{title}</div>}
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-neutral-300 bg-white/60 px-4 py-8 text-center">
      <div className="font-display font-bold text-brand-ink">{title}</div>
      {body && <p className="mx-auto mt-1 max-w-[50ch] text-sm leading-relaxed text-brand-muted">{body}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** Grey block the size of the content it stands in for. Never a spinner. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`rounded-md bg-neutral-200 motion-safe:animate-pulse ${className}`} />;
}
