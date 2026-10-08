"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import type { ThemeConfig } from "@/lib/themes";
import LoginGate from "./login-gate";
import OrderTypeGate from "./order-type-gate";
import { OrderTypeProvider, type DeliveryContext } from "./order-context";
import BottomNav from "./bottom-nav";
import { branchHref, branchKey, branchSupports } from "./branch-utils";
import type { PublicMenu, PublicBranch, OrderType } from "./types";

type AuthState =
  | { kind: "loading" }
  | { kind: "gate" }
  | { kind: "guest"; phone: string; name: string }
  | { kind: "signed_in"; userId: string };

const GUEST_KEY = "menulink:guest";

/** The guest identity this device already gave us, if any. */
function storedGuest(): AuthState | null {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    if (!raw) return null;
    const { phone, name } = JSON.parse(raw);
    return phone ? { kind: "guest", phone, name: name || "" } : null;
  } catch {
    return null;
  }
}

function orderTypeKey(restaurantId: string) {
  return `menulink:orderType:${restaurantId}`;
}

function deliveryKey(restaurantId: string) {
  return `menulink:delivery:${restaurantId}`;
}

/** A resolved delivery zone older than this is discarded — the customer has
 *  probably moved, and a stale fee/address is worse than asking again. */
const DELIVERY_TTL_MS = 6 * 60 * 60 * 1000;

export default function CustomerShell({
  menu,
  tableParam,
  theme,
  notifCenterEnabled = false,
  branch,
  branches,
  children,
}: {
  menu: PublicMenu;
  tableParam: string | null;
  theme: ThemeConfig;
  notifCenterEnabled?: boolean;
  /** The branch this page shows; null for a tenant without branch rows. */
  branch: PublicBranch | null;
  branches: PublicBranch[];
  children: React.ReactNode;
}) {
  const [auth, setAuth] = useState<AuthState>({ kind: "loading" });
  const [orderType, setOrderType] = useState<OrderType | null>(null);
  const [delivery, setDelivery] = useState<DeliveryContext | null>(null);
  // A delivery zone that belongs to ANOTHER branch: its fee and minimum are
  // that branch's, so offer its menu instead of using it here (spec §3.7).
  const [moveFrom, setMoveFrom] = useState<DeliveryContext | null>(null);
  const router = useRouter();
  const googleFirst = theme.loginFlow === "google-first";
  // Branch mode: the branch on screen scopes order types and delivery. Null for
  // single-branch tenants, so their flow is unchanged.
  const scopeBranch = branches.length > 1 ? branch : null;
  const scopeSlug = scopeBranch?.slug ?? null;

  // "Last branch visited" (spec §3.3): record the branch on screen in EVERY
  // shell state — the login and order-type gates replace `children`, so the
  // switcher's own write never mounts there. Above the early returns below.
  useEffect(() => {
    if (!scopeSlug) return;
    try {
      localStorage.setItem(branchKey(menu.restaurant.id), scopeSlug);
    } catch {}
  }, [menu.restaurant.id, scopeSlug]);

  useEffect(() => {
    const sb = createClient();
    sb.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setAuth({ kind: "signed_in", userId: session.user.id });
        return;
      }
      setAuth(storedGuest() ?? { kind: "gate" });
    });

    // A guest has no Supabase session, so every auth event arrives with
    // session = null — including the INITIAL_SESSION one fired right after we
    // subscribe. Sending that straight to "gate" threw guests back to the login
    // wall at random, depending on which of the two callbacks landed last.
    // Fall back to the stored guest identity instead of assuming logged-out.
    const { data: { subscription } } = sb.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setAuth({ kind: "signed_in", userId: session.user.id });
      } else {
        setAuth(storedGuest() ?? { kind: "gate" });
      }
    });
    return () => subscription.unsubscribe();
  }, [googleFirst]);

  // Restore order type and delivery zone TOGETHER.
  //
  // These used to be two effects, and only the delivery half had a TTL. A
  // returning customer therefore kept orderType="delivery" forever while the
  // zone expired after 6h, which skipped OrderTypeGate and left nothing to
  // re-resolve the zone: deliveryFee and minOrder both silently fell back to 0
  // and the order went through without paying for delivery — exactly the bug
  // persisting the context was meant to fix. So a delivery order type may not
  // outlive its zone: if the zone is gone, the gate runs again.
  useEffect(() => {
    const rid = menu.restaurant.id;
    let ctx: DeliveryContext | null = null;
    try {
      const raw = localStorage.getItem(deliveryKey(rid));
      if (raw) {
        const parsed = JSON.parse(raw) as { at: number; ctx: DeliveryContext };
        if (Date.now() - parsed.at > DELIVERY_TTL_MS) localStorage.removeItem(deliveryKey(rid));
        else ctx = parsed.ctx;
      }
    } catch {}
    // A zone resolved on another branch is never used here; ask about it
    // (not at a table, where delivery is irrelevant).
    if (ctx && scopeBranch && ctx.branchId !== scopeBranch.id) {
      if (!tableParam) setMoveFrom(ctx);
      ctx = null;
    }
    if (ctx) setDelivery(ctx);

    if (!googleFirst) return;
    try {
      const stored = localStorage.getItem(orderTypeKey(rid)) as OrderType | null;
      if (!stored) return;
      // A delivery type without its zone, or a type remembered on a branch that
      // offers it while this one doesn't, sends the customer back to the gate.
      if ((stored === "delivery" && !ctx) || (scopeBranch && !branchSupports(scopeBranch, stored))) {
        localStorage.removeItem(orderTypeKey(rid));
        return;
      }
      setOrderType(stored);
    } catch {}
  }, [googleFirst, menu.restaurant.id, scopeBranch, tableParam]);

  function handleDelivery(d: DeliveryContext | null) {
    if (d && scopeBranch && d.branchId !== scopeBranch.id) {
      setMoveFrom(d);
      return;
    }
    setDelivery(d);
    try {
      const key = deliveryKey(menu.restaurant.id);
      if (d) localStorage.setItem(key, JSON.stringify({ at: Date.now(), ctx: d }));
      else localStorage.removeItem(key);
    } catch {}
  }

  function handleGuest(phone: string, name: string) {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ phone, name }));
    setAuth({ kind: "guest", phone, name });
  }

  function handleOrderType(type: OrderType) {
    // Single choke point for every order-type selection (gate, switcher, move
    // sheet): a branch never takes an order type it doesn't offer (spec §3.6).
    if (scopeBranch && !branchSupports(scopeBranch, type)) return;
    setOrderType(type);
    if (type !== "delivery") handleDelivery(null);
    try {
      localStorage.setItem(orderTypeKey(menu.restaurant.id), type);
    } catch {}
  }

  // [switch]: hand the zone and the order type to the branch that serves the
  // address — its shell restores both on mount.
  function moveToBranchOf(d: DeliveryContext) {
    const target = branches.find((b) => b.id === d.branchId);
    setMoveFrom(null);
    if (!target) return;
    try {
      localStorage.setItem(deliveryKey(menu.restaurant.id), JSON.stringify({ at: Date.now(), ctx: d }));
      localStorage.setItem(orderTypeKey(menu.restaurant.id), "delivery");
    } catch {}
    router.replace(branchHref(window.location.pathname, window.location.search, target.slug));
  }

  // Dismissed: drop the other branch's zone so the delivery check runs again.
  function dropMove() {
    setMoveFrom(null);
    handleDelivery(null);
    if (orderType === "delivery") {
      setOrderType(null);
      try {
        localStorage.removeItem(orderTypeKey(menu.restaurant.id));
      } catch {}
    }
  }

  const moveSheet = moveFrom && (
    <BranchMoveSheet
      branchName={moveFrom.branchNameAr}
      onSwitch={() => moveToBranchOf(moveFrom)}
      onPickup={
        scopeBranch && branchSupports(scopeBranch, "pickup")
          ? () => {
              setMoveFrom(null);
              handleOrderType("pickup");
            }
          : undefined
      }
      onClose={dropMove}
    />
  );

  if (auth.kind === "loading") {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center" style={{ background: "var(--bg)" }}>
        <div
          className="w-8 h-8 border-3 border-neutral-200 border-t-neutral-500 rounded-full animate-spin"
          style={theme.menuLayout === "premium-epicurean" ? { borderColor: "rgba(230,195,131,0.2)", borderTopColor: "var(--accent-gold)" } : undefined}
        />
      </div>
    );
  }

  if (auth.kind === "gate") {
    return (
      <LoginGate
        restaurant={{
          id: menu.restaurant.id,
          name: menu.restaurant.name,
          slug: menu.restaurant.slug,
          logo_url: menu.restaurant.logo_url,
          primary_color: menu.restaurant.primary_color,
        }}
        tableParam={tableParam}
        onGuest={handleGuest}
        premium={theme.menuLayout === "premium-epicurean"}
      />
    );
  }

  if (googleFirst && !orderType && !tableParam) {
    return (
      <>
        <OrderTypeGate
          restaurantId={menu.restaurant.id}
          restaurantName={menu.restaurant.name}
          logoUrl={menu.restaurant.logo_url}
          branch={scopeBranch}
          onSelect={handleOrderType}
          onDeliveryConfirm={handleDelivery}
        />
        {moveSheet}
      </>
    );
  }

  return (
    <OrderTypeProvider
      orderType={orderType}
      setOrderType={handleOrderType}
      delivery={delivery}
      setDelivery={handleDelivery}
    >
      <div className="pb-16">{children}</div>
      <BottomNav slug={menu.restaurant.slug} navItems={theme.bottomNavItems} notifCenterEnabled={notifCenterEnabled} variant={theme.menuLayout === "premium-epicurean" ? "premium" : "light"} branchSlug={scopeBranch?.slug ?? null} />
      {moveSheet}
    </OrderTypeProvider>
  );
}

/** «هذا العنوان يتبع فرع …» — the delivery address is served by another branch. */
function BranchMoveSheet({
  branchName,
  onSwitch,
  onPickup,
  onClose,
}: {
  branchName: string;
  onSwitch: () => void;
  /** Absent when the branch on screen doesn't offer pickup. */
  onPickup?: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-white rounded-t-3xl p-5 space-y-3"
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
      >
        <p
          className="text-center font-extrabold text-base text-neutral-900 leading-snug"
          style={{ fontFamily: "var(--font-display)" }}
        >
          هذا العنوان يتبع {branchName} — التحويل لقائمته؟
        </p>
        <button
          onClick={onSwitch}
          className="w-full h-12 rounded-2xl bg-[var(--brand)] text-white font-extrabold text-sm active:translate-y-px shadow-md"
          style={{ fontFamily: "var(--font-display)" }}
        >
          التحويل لقائمة {branchName}
        </button>
        {onPickup && (
          <button
            onClick={onPickup}
            className="w-full h-12 rounded-2xl bg-neutral-800 text-white font-extrabold text-sm active:translate-y-px"
            style={{ fontFamily: "var(--font-display)" }}
          >
            🏪 استلام من هذا الفرع بدلاً من ذلك
          </button>
        )}
      </div>
    </div>
  );
}
