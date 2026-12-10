"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { createClient } from "@/lib/supabase-browser";
import HoursEditor from "../hours-editor";
import type { HoursJson } from "@/lib/hours";
import type { Icon } from "@phosphor-icons/react";
import { ShoppingBagIcon } from "@phosphor-icons/react/dist/ssr/ShoppingBag";
import { MopedIcon } from "@phosphor-icons/react/dist/ssr/Moped";
import { ArmchairIcon } from "@phosphor-icons/react/dist/ssr/Armchair";
import { CarIcon } from "@phosphor-icons/react/dist/ssr/Car";
import { WhatsappLogoIcon } from "@phosphor-icons/react/dist/ssr/WhatsappLogo";
import { MapPinIcon } from "@phosphor-icons/react/dist/ssr/MapPin";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/ssr/PencilSimple";
import { StarIcon } from "@phosphor-icons/react/dist/ssr/Star";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";

// Leaflet touches window on import, so it can't be server-rendered.
// Reuses the map already built for the zones editor rather than a second one.
const ZoneMap = dynamic(() => import("../zones/zone-map"), {
  ssr: false,
  loading: () => <div className="h-64 rounded-2xl bg-surface-container animate-pulse" />,
});

type BranchRow = {
  id: string;
  restaurant_id: string;
  name_ar: string;
  name_en: string | null;
  slug: string;
  whatsapp: string | null;
  phone: string | null;
  address_ar: string | null;
  address_en: string | null;
  lat: number | null;
  lng: number | null;
  supports_delivery: boolean;
  supports_pickup: boolean;
  supports_dine_in: boolean;
  supports_car: boolean;
  hours_json: Record<string, string | string[] | null> | null;
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
};

type Props = {
  restaurantId: string;
  initialBranches: BranchRow[];
};

const EMPTY_FORM = {
  name_ar: "",
  name_en: "",
  slug: "",
  whatsapp: "",
  phone: "",
  address_ar: "",
  address_en: "",
  supports_delivery: true,
  supports_pickup: true,
  supports_dine_in: false,
  supports_car: false,
  // Coordinates used to be settable ONLY as a side-effect of saving a delivery
  // zone, which sits behind the delivery_zones addon while this page sits
  // behind multi_branch — so a tenant with only multi_branch could never
  // geolocate a branch, and nearest-branch silently could not work for them.
  lat: null as number | null,
  lng: null as number | null,
  hours_json: null as HoursJson,
};

type FormState = typeof EMPTY_FORM;

export default function BranchesEditor({ restaurantId, initialBranches }: Props) {
  const [branches, setBranches] = useState<BranchRow[]>(initialBranches);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openAdd() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setShowForm(true);
  }

  function openEdit(b: BranchRow) {
    setEditingId(b.id);
    setForm({
      name_ar: b.name_ar,
      name_en: b.name_en ?? "",
      slug: b.slug,
      whatsapp: b.whatsapp ?? "",
      phone: b.phone ?? "",
      address_ar: b.address_ar ?? "",
      address_en: b.address_en ?? "",
      supports_delivery: b.supports_delivery,
      supports_pickup: b.supports_pickup,
      supports_dine_in: b.supports_dine_in,
      supports_car: b.supports_car,
      lat: b.lat,
      lng: b.lng,
      hours_json: b.hours_json,
    });
    setError(null);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setError(null);
  }

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function autoSlug(name: string) {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9؀-ۿ]+/g, "-")
      .replace(/^-+|-+$/g, "")
      || "branch";
  }

  async function save() {
    if (!form.name_ar.trim()) {
      setError("اسم الفرع بالعربي مطلوب");
      return;
    }
    const slug = form.slug.trim() || autoSlug(form.name_ar);
    setSaving(true);
    setError(null);
    const sb = createClient();

    const payload = {
      restaurant_id: restaurantId,
      name_ar: form.name_ar.trim(),
      name_en: form.name_en.trim() || null,
      slug,
      whatsapp: form.whatsapp.trim() || null,
      phone: form.phone.trim() || null,
      address_ar: form.address_ar.trim() || null,
      address_en: form.address_en.trim() || null,
      supports_delivery: form.supports_delivery,
      supports_pickup: form.supports_pickup,
      supports_dine_in: form.supports_dine_in,
      supports_car: form.supports_car,
      // Written unconditionally (not `if (lat && lng)` like the zones editor)
      // so coordinates can actually be cleared, and so a legitimate 0 isn't
      // dropped by a truthiness check.
      lat: form.lat,
      lng: form.lng,
      hours_json: form.hours_json ?? null,
    };

    if (editingId) {
      const { error: err } = await sb
        .from("restaurant_branches")
        .update(payload)
        .eq("id", editingId);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
      setBranches((arr) =>
        arr.map((b) => (b.id === editingId ? { ...b, ...payload } : b))
      );
    } else {
      const nextSort = (branches[branches.length - 1]?.sort_order ?? 0) + 10;
      const { data, error: err } = await sb
        .from("restaurant_branches")
        .insert({ ...payload, sort_order: nextSort })
        .select("*")
        .single();
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
      setBranches((arr) => [...arr, data as BranchRow]);
    }
    setSaving(false);
    closeForm();
  }

  async function toggleActive(b: BranchRow) {
    if (b.is_default && b.is_active) return;
    const sb = createClient();
    const { error: err } = await sb
      .from("restaurant_branches")
      .update({ is_active: !b.is_active })
      .eq("id", b.id);
    if (err) return;
    setBranches((arr) =>
      arr.map((x) => (x.id === b.id ? { ...x, is_active: !x.is_active } : x))
    );
  }

  async function setDefault(b: BranchRow) {
    if (b.is_default) return;
    const sb = createClient();
    // Remove default from current default
    await sb
      .from("restaurant_branches")
      .update({ is_default: false })
      .eq("restaurant_id", restaurantId)
      .eq("is_default", true);
    // Set new default
    const { error: err } = await sb
      .from("restaurant_branches")
      .update({ is_default: true, is_active: true })
      .eq("id", b.id);
    if (err) return;
    setBranches((arr) =>
      arr.map((x) => ({
        ...x,
        is_default: x.id === b.id,
        is_active: x.id === b.id ? true : x.is_active,
      }))
    );
  }

  async function deleteBranch(b: BranchRow) {
    if (b.is_default) return;
    if (!confirm(`حذف فرع "${b.name_ar}"؟ لا يمكن التراجع.`)) return;
    const sb = createClient();
    const { error: err } = await sb
      .from("restaurant_branches")
      .delete()
      .eq("id", b.id);
    if (err) {
      alert(err.message);
      return;
    }
    setBranches((arr) => arr.filter((x) => x.id !== b.id));
  }

  const serviceFlags: { key: keyof FormState; label: string; icon: Icon }[] = [
    { key: "supports_pickup", label: "استلام", icon: ShoppingBagIcon },
    { key: "supports_delivery", label: "توصيل", icon: MopedIcon },
    { key: "supports_dine_in", label: "جلوس", icon: ArmchairIcon },
    { key: "supports_car", label: "سيارة", icon: CarIcon },
  ];

  return (
    <div className="space-y-4">
      <button
        onClick={openAdd}
        className="h-11 px-5 rounded-2xl bg-primary-container text-white font-extrabold hover:opacity-90 active:translate-y-px"
      >
        + إضافة فرع
      </button>

      {/* Branch list */}
      {branches.length === 0 ? (
        <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-6 text-center">
          <p className="text-sm text-on-surface-variant">لم تضف أي فرع بعد.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {branches.map((b) => (
            <li
              key={b.id}
              className={
                "bg-surface-lowest border rounded-2xl p-4 space-y-3 " +
                (b.is_active
                  ? "border-outline-variant"
                  : "border-outline-variant opacity-60")
              }
            >
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex-1 min-w-[200px]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-lg font-bold">{b.name_ar}</span>
                    {b.name_en && (
                      <span className="text-sm text-outline" dir="ltr">
                        {b.name_en}
                      </span>
                    )}
                    {b.is_default && (
                      <span className="text-[10px] bg-primary/10 text-primary border border-primary/20 rounded-full px-2 py-0.5 font-bold">
                        افتراضي
                      </span>
                    )}
                    {!b.is_active && (
                      <span className="text-[10px] bg-surface-container text-on-surface-variant border border-outline-variant rounded-full px-2 py-0.5">
                        معطّل
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-on-surface-variant mt-1 space-y-0.5">
                    {b.whatsapp && (
                      <div dir="ltr" className="inline-flex items-center gap-1 ml-3">
                        <WhatsappLogoIcon size={14} aria-hidden /> {b.whatsapp}
                      </div>
                    )}
                    {b.address_ar && <div className="flex items-start gap-1"><MapPinIcon size={14} className="mt-px shrink-0" aria-hidden /> {b.address_ar}</div>}
                  </div>
                  <div className="flex gap-2 mt-2 flex-wrap">
                    {b.supports_pickup && (
                      <span className="inline-flex items-center gap-1 text-[10px] bg-success-container text-success border border-success-line rounded-full px-2 py-0.5">
                        <ShoppingBagIcon size={12} aria-hidden /> استلام
                      </span>
                    )}
                    {b.supports_delivery && (
                      <span className="inline-flex items-center gap-1 text-[10px] bg-info-container text-info border border-info-line rounded-full px-2 py-0.5">
                        <MopedIcon size={12} aria-hidden /> توصيل
                      </span>
                    )}
                    {b.supports_dine_in && (
                      <span className="inline-flex items-center gap-1 text-[10px] bg-warn-container text-warn border border-warn-line rounded-full px-2 py-0.5">
                        <ArmchairIcon size={12} aria-hidden /> جلوس
                      </span>
                    )}
                    {b.supports_car && (
                      <span className="inline-flex items-center gap-1 text-[10px] bg-accent-container text-accent border border-accent-line rounded-full px-2 py-0.5">
                        <CarIcon size={12} aria-hidden /> سيارة
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => openEdit(b)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-surface-container text-on-surface-variant text-xs font-semibold hover:bg-surface-high"
                  >
                    <PencilSimpleIcon size={14} aria-hidden /> تعديل
                  </button>
                  {!b.is_default && (
                    <button
                      onClick={() => setDefault(b)}
                      className="inline-flex items-center h-9 px-3 rounded-lg bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20"
                      title="تعيين كافتراضي"
                      aria-label="تعيين كافتراضي"
                    >
                      <StarIcon size={16} aria-hidden />
                    </button>
                  )}
                  <button
                    onClick={() => toggleActive(b)}
                    disabled={b.is_default && b.is_active}
                    className={
                      "h-9 px-3 rounded-lg text-xs font-semibold " +
                      (b.is_active
                        ? "bg-warn-container text-warn hover:bg-warn-container"
                        : "bg-success-container text-success hover:bg-success-container")
                    }
                    title={b.is_active ? "تعطيل" : "تفعيل"}
                  >
                    {b.is_active ? "تعطيل" : "تفعيل"}
                  </button>
                  {!b.is_default && (
                    <button
                      onClick={() => deleteBranch(b)}
                      className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-error-container text-error hover:bg-error-container border border-error-line"
                      title="حذف"
                      aria-label="حذف"
                    >
                      <XIcon size={16} aria-hidden />
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Add/Edit modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/40 p-4">
          <div className="bg-surface-lowest rounded-3xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto" dir="rtl">
            <div className="p-5 border-b border-outline-variant">
              <h3 className="text-lg font-bold">
                {editingId ? "تعديل الفرع" : "إضافة فرع جديد"}
              </h3>
            </div>
            <div className="p-5 space-y-4">
              {/* Name AR */}
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  اسم الفرع (عربي) *
                </label>
                <input
                  type="text"
                  value={form.name_ar}
                  onChange={(e) => {
                    updateField("name_ar", e.target.value);
                    if (!editingId && !form.slug) {
                      updateField("slug", autoSlug(e.target.value));
                    }
                  }}
                  className="w-full h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-sm"
                  placeholder="مثال: فرع العزيزية"
                />
              </div>

              {/* Name EN */}
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  اسم الفرع (إنجليزي)
                </label>
                <input
                  type="text"
                  value={form.name_en}
                  onChange={(e) => updateField("name_en", e.target.value)}
                  className="w-full h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-sm"
                  dir="ltr"
                  placeholder="e.g. Aziziyah Branch"
                />
              </div>

              {/* Slug */}
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  الرابط (slug)
                </label>
                <input
                  type="text"
                  value={form.slug}
                  onChange={(e) => updateField("slug", e.target.value)}
                  className="w-full h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-sm font-mono"
                  dir="ltr"
                  placeholder="aziziyah"
                />
              </div>

              {/* WhatsApp + Phone */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                    واتساب
                  </label>
                  <input
                    type="text"
                    value={form.whatsapp}
                    onChange={(e) => updateField("whatsapp", e.target.value)}
                    className="w-full h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-sm font-mono"
                    dir="ltr"
                    placeholder="966500000000"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                    هاتف
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    className="w-full h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-sm font-mono"
                    dir="ltr"
                    placeholder="0114000000"
                  />
                </div>
              </div>

              {/* Address AR */}
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  العنوان (عربي)
                </label>
                <input
                  type="text"
                  value={form.address_ar}
                  onChange={(e) => updateField("address_ar", e.target.value)}
                  className="w-full h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-sm"
                  placeholder="حي العزيزية، شارع الأمير فيصل"
                />
              </div>

              {/* Address EN */}
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                  العنوان (إنجليزي)
                </label>
                <input
                  type="text"
                  value={form.address_en}
                  onChange={(e) => updateField("address_en", e.target.value)}
                  className="w-full h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-sm"
                  dir="ltr"
                  placeholder="Al Aziziyah, Prince Faisal St."
                />
              </div>

              {/* Service types */}
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-2">
                  أنواع الخدمة
                </label>
                <div className="flex gap-3 flex-wrap">
                  {serviceFlags.map((s) => (
                    <label
                      key={s.key}
                      className={
                        "flex items-center gap-2 px-3 py-2 rounded-2xl border cursor-pointer transition-colors " +
                        (form[s.key]
                          ? "border-primary bg-primary/5"
                          : "border-outline-variant hover:border-outline-variant")
                      }
                    >
                      <input
                        type="checkbox"
                        checked={form[s.key] as boolean}
                        onChange={(e) =>
                          updateField(s.key, e.target.checked as never)
                        }
                        className="accent-primary"
                      />
                      <span className="text-sm inline-flex items-center gap-1.5">
                        <s.icon size={16} aria-hidden /> {s.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Branch location — needed by find_nearest_branch. Without
                  coordinates a branch is invisible to the radius arm of that
                  RPC, so nearest-branch quietly never picks it. */}
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-2">
                  موقع الفرع على الخريطة
                </label>
                <ZoneMap
                  branchLat={form.lat}
                  branchLng={form.lng}
                  areaType="radius"
                  radiusKm={0}
                  polygonGeoJson={null}
                  onBranchLocationChange={(lat, lng) => {
                    updateField("lat", lat as never);
                    updateField("lng", lng as never);
                  }}
                  // Zones are edited on /admin/zones; here the map is only a
                  // location picker, so polygon drawing is inert.
                  onPolygonChange={() => {}}
                />
                <div className="flex items-center gap-2 mt-1.5">
                  <p className="text-[11px] text-on-surface-variant">
                    {form.lat != null && form.lng != null
                      ? `${form.lat.toFixed(5)}, ${form.lng.toFixed(5)}`
                      : "انقر على الخريطة لتحديد موقع الفرع — مطلوب لاقتراح أقرب فرع للعميل."}
                  </p>
                  {form.lat != null && (
                    <button
                      type="button"
                      onClick={() => {
                        updateField("lat", null as never);
                        updateField("lng", null as never);
                      }}
                      className="text-[11px] text-on-surface-variant underline mr-auto"
                    >
                      مسح الموقع
                    </button>
                  )}
                </div>
              </div>

              {/* Per-branch hours. Blank = inherit the restaurant's. */}
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-2">
                  أوقات عمل هذا الفرع
                </label>
                <HoursEditor
                  value={form.hours_json}
                  onChange={(next) => updateField("hours_json", next as never)}
                  inheritLabel="يتبع أوقات عمل المطعم — حدّد أوقاتاً خاصة بهذا الفرع فقط إذا كانت مختلفة."
                />
              </div>

              {error && (
                <p className="text-xs text-error bg-error-container border border-error-line rounded-lg px-3 py-2">
                  {error}
                </p>
              )}
            </div>

            <div className="p-4 border-t border-outline-variant flex gap-2">
              <button
                onClick={closeForm}
                className="flex-1 px-4 py-2.5 rounded-2xl border border-outline-variant text-sm font-semibold hover:bg-surface-low"
              >
                إلغاء
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 px-4 py-2.5 rounded-2xl bg-primary-container text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {saving
                  ? "جاري الحفظ..."
                  : editingId
                    ? "حفظ التعديلات"
                    : "إضافة الفرع"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
