"use client";

// Client half of the admin shell: the active-link state and the mobile drawer.
// The layout persists across client navigation, so the active link has to come
// from usePathname(), not from a request header. Icons arrive as server-rendered
// children, so no component functions cross the server/client boundary.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ListIcon } from "@phosphor-icons/react/dist/ssr/List";
import { LockSimpleIcon } from "@phosphor-icons/react/dist/ssr/LockSimple";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";
import { Modal, ModalActions } from "./dialog";
import { btn } from "./kit";

export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const path = usePathname() ?? "";
  const active = href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/");
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-11 items-center gap-3 whitespace-nowrap rounded-md border-s-[3px] px-3 text-sm transition ${
        active
          ? "border-brand-primary bg-white font-bold text-brand-ink"
          : "border-transparent text-neutral-600 hover:bg-white/70 hover:text-brand-ink"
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
        className="flex h-11 w-full items-center gap-3 whitespace-nowrap rounded-md border-s-[3px] border-transparent px-3 text-sm text-brand-muted transition hover:bg-white/70 hover:text-brand-ink active:translate-y-px"
      >
        {children}
        {label}
        <LockSimpleIcon size={16} aria-hidden className="ms-auto shrink-0" />
        <span className="sr-only">(مقفلة)</span>
      </button>
      {open && (
        <Modal title={label} onClose={() => setOpen(false)}>
          <div className="space-y-3 px-5 py-4 text-sm leading-relaxed">
            <p>{pitch}</p>
            <p className="flex items-start gap-2 rounded-md bg-neutral-50 p-3">
              <LockSimpleIcon size={18} aria-hidden className="mt-0.5 shrink-0 text-brand-muted" />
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

/** Menu button + native modal <dialog> drawer for screens below md. */
export function MobileNav({ title, children }: { title: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const path = usePathname();

  // Following a link inside the drawer changes the path: close it.
  useEffect(() => {
    dialog.current?.close();
  }, [path]);

  return (
    <>
      <button
        type="button"
        aria-label="فتح القائمة"
        aria-controls="admin-drawer"
        aria-expanded={open}
        onClick={() => {
          dialog.current?.showModal();
          closeBtn.current?.focus();
          setOpen(true);
        }}
        className="-ms-2 inline-flex h-11 w-11 items-center justify-center rounded-md text-brand-ink hover:bg-neutral-100 active:translate-y-px md:hidden"
      >
        <ListIcon size={24} aria-hidden />
      </button>

      <dialog
        id="admin-drawer"
        ref={dialog}
        aria-labelledby="admin-drawer-title"
        onClose={() => setOpen(false)}
        // Light dismiss: a press on the backdrop targets the dialog itself and
        // lands outside its box. Keyboard clicks target the focused child, so
        // they never reach this branch.
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const r = e.currentTarget.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
            e.currentTarget.close();
          }
        }}
        className="fixed inset-y-0 start-0 end-auto m-0 h-[100dvh] max-h-none w-[min(20rem,85vw)] max-w-none overscroll-contain bg-brand-bg p-0 text-brand-ink backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-neutral-950/40 open:motion-safe:animate-drawer-in"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-14 items-center justify-between gap-3 border-b border-brand-line bg-white px-4">
            <div id="admin-drawer-title" className="truncate font-display font-bold">
              {title}
            </div>
            <button
              ref={closeBtn}
              type="button"
              aria-label="إغلاق القائمة"
              onClick={() => dialog.current?.close()}
              className="-me-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-neutral-100 active:translate-y-px"
            >
              <XIcon size={22} aria-hidden />
            </button>
          </div>
          {/* Any link tap closes the drawer, including the page already open
              (its pathname does not change, so the effect above won't fire). */}
          <div
            className="flex-1 overflow-y-auto p-3"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("a")) dialog.current?.close();
            }}
          >
            {children}
          </div>
        </div>
      </dialog>
    </>
  );
}
