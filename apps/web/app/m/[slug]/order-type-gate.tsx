"use client";

import { useState } from "react";
import type { OrderType, PublicBranch } from "./types";
import DeliveryCheckSheet from "./delivery-check-sheet";
import type { DeliveryContext } from "./order-context";
import { branchSupports } from "./branch-utils";

const ORDER_TYPES: { key: OrderType; icon: string; label: string; desc: string }[] = [
  { key: "delivery", icon: "🚗", label: "توصيل", desc: "نوصلك لباب بيتك" },
  { key: "pickup", icon: "🏪", label: "استلام من الفرع", desc: "جهّز طلبك وتعال استلمه" },
  { key: "dine_in", icon: "🪑", label: "تناول في المطعم", desc: "اطلب وأنت في المكان" },
  { key: "car", icon: "🚙", label: "استلام بالسيارة", desc: "نجيك للسيارة" },
];

export default function OrderTypeGate({
  restaurantId,
  restaurantName,
  logoUrl,
  branch = null,
  onSelect,
  onDeliveryConfirm,
}: {
  restaurantId: string;
  restaurantName: string;
  logoUrl: string | null;
  /** Branch mode only: offer just this branch's order types (spec §3.6). */
  branch?: PublicBranch | null;
  onSelect: (type: OrderType) => void;
  onDeliveryConfirm: (d: DeliveryContext) => void;
}) {
  const [showDeliveryCheck, setShowDeliveryCheck] = useState(false);
  const types = branch ? ORDER_TYPES.filter((t) => branchSupports(branch, t.key)) : ORDER_TYPES;

  function handleTap(key: OrderType) {
    if (key === "delivery") {
      setShowDeliveryCheck(true);
      return;
    }
    onSelect(key);
  }

  return (
    <div
      className="min-h-[100dvh] flex flex-col items-center justify-center px-6"
      dir="rtl"
      style={{ background: "var(--bg)" }}
    >
      {logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={restaurantName}
          className="w-20 h-20 rounded-2xl object-cover border-2 border-white shadow-lg mb-5"
        />
      )}

      <h1
        className="text-xl font-extrabold text-[var(--ink)] mb-1"
        style={{ fontFamily: "var(--font-display)" }}
      >
        كيف تبي تطلب؟
      </h1>
      <p className="text-sm text-[var(--text-secondary)] mb-6">اختر طريقة الاستلام</p>

      <div className="w-full max-w-sm space-y-3">
        {types.map((t) => (
          <button
            key={t.key}
            onClick={() => handleTap(t.key)}
            className="w-full flex items-center gap-4 rounded-2xl border-2 border-[var(--card-border,#e5e7eb)] bg-[var(--card-bg,#fff)] px-4 py-4 hover:border-[var(--brand)] active:translate-y-px transition-colors"
          >
            <span className="text-3xl">{t.icon}</span>
            <div className="flex-1 min-w-0 text-right">
              <div
                className="font-extrabold text-[var(--ink)] text-base"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {t.label}
              </div>
              <div className="text-xs text-[var(--text-secondary,#71717a)] mt-0.5">{t.desc}</div>
            </div>
            <span className="text-neutral-300 text-lg">←</span>
          </button>
        ))}
      </div>

      {showDeliveryCheck && (
        <DeliveryCheckSheet
          restaurantId={restaurantId}
          restaurantName={restaurantName}
          onConfirm={(d) => {
            setShowDeliveryCheck(false);
            onDeliveryConfirm(d);
            onSelect("delivery");
          }}
          onSwitchPickup={() => {
            setShowDeliveryCheck(false);
            onSelect("pickup");
          }}
          onClose={() => setShowDeliveryCheck(false)}
        />
      )}
    </div>
  );
}
