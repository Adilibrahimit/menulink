"use client";

// Client half of the admin shell (Material 3 navigation): a rail at md and up,
// a bottom bar on phones, and one «المزيد» sheet both of them open.
// The layout persists across client navigation, so the active state comes
// from usePathname(), not from a request header. Icons arrive as
// server-rendered nodes, so no component functions cross the boundary.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DotsThreeIcon } from "@phosphor-icons/react/dist/ssr/DotsThree";
import { LockSimpleIcon } from "@phosphor-icons/react/dist/ssr/LockSimple";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";
import { Modal, ModalActions } from "./dialog";
import { btn, iconBtn } from "./kit";

export type Dest = { href: string; label: string; icon: ReactNode; iconActive: ReactNode };

const isActive = (path: string, href: string) =>
  href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/");

const ROW =
  "flex h-14 w-full items-center gap-3 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition active:scale-[0.98]";

/** A row in the «المزيد» sheet. */
export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const active = isActive(usePathname() ?? "", href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`${ROW} ${
        active
          ? "bg-secondary-container font-bold text-on-secondary-container"
          : "text-on-surface-variant hover:bg-on-surface/[0.08] hover:text-on-surface"
      }`}
    >
      {children}
    </Link>
  );
}

/**
 * A feature this restaurant hasn't bought: visible so the owner knows it
 * exists, but it opens a short explanation instead of the gated page.
 */
export function LockedNavItem({ label, pitch, children }: { label: string; pitch: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`${ROW} text-on-surface-variant hover:bg-on-surface/[0.08] hover:text-on-surface`}
      >
        {children}
        {label}
        <LockSimpleIcon size={18} aria-hidden className="ms-auto shrink-0 text-outline" />
        <span className="sr-only">(مقفلة)</span>
      </button>
      {open && (
        <Modal title={label} onClose={() => setOpen(false)}>
          <div className="space-y-3 px-5 pb-2 text-sm leading-relaxed">
            <p>{pitch}</p>
            <p className="flex items-start gap-2 rounded-2xl bg-surface-container p-4">
              <LockSimpleIcon size={18} aria-hidden className="mt-0.5 shrink-0 text-on-surface-variant" />
              غير مفعّلة لمطعمك حالياً. لتفعيلها تواصل مع فريق MenuLink.
            </p>
          </div>
          <ModalActions>
            {/* method="dialog" closes the native dialog; its close event unmounts it. */}
            <form method="dialog">
              <button data-autofocus className={btn("primary")}>
                حسناً
              </button>
            </form>
          </ModalActions>
        </Modal>
      )}
    </>
  );
}

/** Indicator pill + label: one destination in the rail or the bottom bar. */
function DestItem({ active, icon, label, pill }: { active: boolean; icon: ReactNode; label: string; pill: string }) {
  return (
    <>
      <span
        className={`grid h-8 ${pill} place-items-center rounded-full transition-colors ${
          active ? "bg-secondary-container text-on-secondary-container" : "group-hover:bg-on-surface/[0.08]"
        }`}
      >
        {icon}
      </span>
      <span className={`max-w-full truncate text-xs ${active ? "font-bold text-on-surface" : "font-semibold"}`}>{label}</span>
    </>
  );
}

/**
 * Rail (md and up) + bottom bar (phones) + the «المزيد» sheet.
 * `dests` are the open everyday pages in order; the bar shows the first three,
 * the rail all of them. `more` is the sheet's content, rendered on the server.
 */
export function AdminNav({ dests, more, logo }: { dests: Dest[]; more: ReactNode; logo: ReactNode }) {
  const path = usePathname() ?? "";
  const sheet = useRef<HTMLDialogElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const bar = dests.slice(0, 3);
  // «المزيد» is the active tab when the page open is one it lists.
  const moreActiveRail = !dests.some((d) => isActive(path, d.href));
  const moreActiveBar = !bar.some((d) => isActive(path, d.href));

  // Following a link inside the sheet changes the path: close it.
  useEffect(() => {
    sheet.current?.close();
  }, [path]);

  const openSheet = () => {
    sheet.current?.showModal();
    closeBtn.current?.focus();
    setOpen(true);
  };

  const moreBtn = (active: boolean, pill: string, cls: string) => (
    <button type="button" onClick={openSheet} aria-haspopup="dialog" aria-expanded={open} className={cls}>
      <DestItem active={active} pill={pill} label="المزيد" icon={<DotsThreeIcon size={24} weight="bold" aria-hidden />} />
    </button>
  );

  return (
    <>
      <nav
        aria-label="أقسام اللوحة"
        className="sticky top-0 hidden h-[100dvh] flex-col items-center gap-1 overflow-y-auto bg-surface-low py-4 [scrollbar-width:none] md:col-start-1 md:row-start-1 md:flex"
      >
        <div className="mb-4">{logo}</div>
        {dests.map((d) => {
          const active = isActive(path, d.href);
          return (
            <Link
              key={d.href}
              href={d.href}
              aria-current={active ? "page" : undefined}
              className="group flex w-full flex-col items-center gap-1 px-1 py-1.5 text-on-surface-variant"
            >
              <DestItem active={active} pill="w-14" label={d.label} icon={active ? d.iconActive : d.icon} />
            </Link>
          );
        })}
        {moreBtn(moreActiveRail, "w-14", "group flex w-full flex-col items-center gap-1 px-1 py-1.5 text-on-surface-variant")}
      </nav>

      <nav
        aria-label="أقسام اللوحة"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 bg-surface-container pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_rgb(var(--md-outline-variant))] md:hidden"
      >
        {bar.map((d) => {
          const active = isActive(path, d.href);
          return (
            <Link
              key={d.href}
              href={d.href}
              aria-current={active ? "page" : undefined}
              className="group flex h-20 min-w-0 flex-col items-center justify-center gap-1 px-1 text-on-surface-variant"
            >
              <DestItem active={active} pill="w-16" label={d.label} icon={active ? d.iconActive : d.icon} />
            </Link>
          );
        })}
        {moreBtn(moreActiveBar, "w-16", "group col-start-4 flex h-20 min-w-0 flex-col items-center justify-center gap-1 px-1 text-on-surface-variant")}
      </nav>

      <dialog
        ref={sheet}
        aria-labelledby="admin-more-title"
        onClose={() => setOpen(false)}
        // Light dismiss: a press on the backdrop targets the dialog itself and
        // lands outside its box. Keyboard clicks target the focused child.
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const r = e.currentTarget.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
            e.currentTarget.close();
          }
        }}
        // Bottom sheet on phones; a drawer from the rail side on desktop.
        className="!m-0 fixed inset-x-0 bottom-0 top-auto max-h-[85dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] bg-surface-low p-0 text-on-surface shadow-2xl backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-scrim/40 open:motion-safe:animate-sheet-up md:inset-y-0 md:start-0 md:end-auto md:h-[100dvh] md:max-h-none md:w-[22rem] md:rounded-none md:rounded-e-[28px] md:open:motion-safe:animate-drawer-in"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-surface-low px-5 pb-2 pt-4">
          <h2 id="admin-more-title" className="font-display text-xl font-bold">
            المزيد
          </h2>
          <button
            ref={closeBtn}
            type="button"
            aria-label="إغلاق"
            onClick={() => sheet.current?.close()}
            className={`-me-2 ${iconBtn}`}
          >
            <XIcon size={22} aria-hidden />
          </button>
        </div>
        {/* Any link tap closes the sheet, including the page already open
            (its pathname does not change, so the effect above won't fire). */}
        <div
          className="px-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) sheet.current?.close();
          }}
        >
          {more}
        </div>
      </dialog>
    </>
  );
}
