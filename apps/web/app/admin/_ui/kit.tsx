// Tenant-admin UI kit: Material Design 3 roles from app/globals.css (seed
// MenuLink red #D32027). DESIGN.md "Tenant admin" is the source: warm-neutral
// surface, white tonal cards without borders, fully rounded 48px buttons,
// Tajawal headings, Cairo body, no emoji. Colours come from the role tokens
// only (bg-surface-lowest, text-on-surface-variant, bg-error-container...);
// scripts/check-admin-palette.mjs fails on raw Tailwind palette classes.
// Server-safe on purpose (no hooks) so every page can use it.
import type { ReactNode } from "react";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { InfoIcon } from "@phosphor-icons/react/dist/ssr/Info";
import { WarningIcon } from "@phosphor-icons/react/dist/ssr/Warning";
import { WarningOctagonIcon } from "@phosphor-icons/react/dist/ssr/WarningOctagon";

type Variant = "primary" | "tonal" | "secondary" | "ghost" | "danger";

const VARIANT: Record<Variant, string> = {
  // Filled: the one main action on a screen.
  primary: "bg-primary-container text-on-primary-container shadow-sm hover:bg-primary hover:shadow",
  // Tonal: a strong second action.
  tonal: "bg-secondary-container text-on-secondary-container hover:bg-secondary-container/80",
  // Outlined: ordinary actions.
  secondary: "border border-outline-variant bg-surface-lowest text-on-surface hover:bg-surface-high",
  // Quiet: tertiary actions inside cards and toolbars.
  ghost: "bg-surface-container text-on-surface hover:bg-surface-high",
  danger: "bg-error-container text-on-error-container hover:bg-error-container/70",
};

/** Class string for a <button> or a <Link> that should look like one. */
export function btn(variant: Variant = "secondary", size: "md" | "sm" = "md") {
  const s = size === "sm" ? "h-10 px-4" : "h-12 px-6";
  return `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-bold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 ${s} ${VARIANT[variant]}`;
}

/** Round 48px icon button. Give it an aria-label. */
export const iconBtn =
  "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-on-surface/[0.08] active:bg-on-surface/[0.12] disabled:pointer-events-none disabled:opacity-40";

/** Form controls: label above, 16px text so iOS does not zoom on focus. */
export const labelCls = "mb-2 block text-sm font-semibold text-on-surface";
export const inputCls =
  "w-full h-12 rounded-xl border border-outline bg-surface-lowest px-4 text-base text-on-surface outline-none transition placeholder:text-on-surface-variant/60 focus:border-primary focus:shadow-[inset_0_0_0_1px_rgb(var(--md-primary))]";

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
        <h1 className="font-display text-[28px] font-bold leading-tight text-on-surface [overflow-wrap:anywhere]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-on-surface-variant">{description}</p>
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
    <section className={`rounded-3xl bg-surface-lowest ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 className="font-display text-lg font-bold text-on-surface">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-3xl bg-surface-lowest p-5">
      <div className="text-sm text-on-surface-variant">{label}</div>
      <div className="mt-1 font-display text-3xl font-bold tabular-nums text-on-surface">{value}</div>
      {hint && <div className="mt-1 text-xs leading-relaxed text-on-surface-variant">{hint}</div>}
    </div>
  );
}

const NOTICE = {
  info: { cls: "bg-info-container text-on-info-container", Icon: InfoIcon },
  warn: { cls: "bg-warn-container text-on-warn-container", Icon: WarningIcon },
  error: { cls: "bg-error-container text-on-error-container", Icon: WarningOctagonIcon },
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
    <div role={tone === "error" ? "alert" : undefined} className={`flex gap-3 rounded-2xl p-4 text-sm ${cls}`}>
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
    <div className="rounded-3xl border border-dashed border-outline-variant bg-surface-lowest/60 px-4 py-10 text-center">
      <div className="font-display text-lg font-bold text-on-surface">{title}</div>
      {body && <p className="mx-auto mt-1 max-w-[50ch] text-sm leading-relaxed text-on-surface-variant">{body}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/** Grey block the size of the content it stands in for. Never a spinner. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`rounded-xl bg-surface-high motion-safe:animate-pulse ${className}`} />;
}

/**
 * Material 3 switch. A real button with role="switch"; the caller passes an
 * aria-label naming what it turns on ("ظاهر للعملاء: برجر").
 */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      // 48px tall hit area around the 32px track.
      className="group relative inline-flex h-12 w-[60px] shrink-0 items-center justify-center rounded-full disabled:opacity-40"
    >
      <span
        aria-hidden
        className={`relative h-8 w-[52px] rounded-full transition-colors ${
          checked ? "bg-primary" : "bg-surface-high shadow-[inset_0_0_0_2px_rgb(var(--md-outline))]"
        }`}
      >
        <span
          className={`absolute start-1 top-1 grid h-6 w-6 place-items-center rounded-full transition-transform duration-200 ease-out ${
            checked
              ? "bg-surface-lowest text-primary ltr:translate-x-5 rtl:-translate-x-5"
              : "scale-[0.67] bg-outline group-hover:bg-on-surface-variant"
          }`}
        >
          {checked && <CheckIcon size={14} weight="bold" />}
        </span>
      </span>
    </button>
  );
}
