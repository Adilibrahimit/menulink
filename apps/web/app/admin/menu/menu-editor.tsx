"use client";

// Menu editor (DESIGN.md "Tenant admin"). One selected category drives both
// layouts: chips + a list on phones, a category pane + a table at lg. A row
// keeps the quick edits (visible switch; price inline at lg when the item has
// one size); everything else lives in the item sheet.
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { ALLERGENS } from "@/lib/allergens";
import type { CategoryWithItems } from "./page";
import AddItemModal from "./add-item-modal";
import AddCategoryModal from "./add-category-modal";
import ModifiersPanel from "./modifiers-panel";
import UnsplashPicker from "./unsplash-picker";
import { optimizeImage, fetchAndOptimize } from "./optimize-image";
import { EmptyState, Switch, btn, iconBtn, inputCls, labelCls } from "../_ui/kit";
import { Modal, useAsk } from "../_ui/dialog";
import { sar } from "../_lib/format";
import type { Icon } from "@phosphor-icons/react";
import { ArrowsDownUpIcon } from "@phosphor-icons/react/dist/ssr/ArrowsDownUp";
import { CameraIcon } from "@phosphor-icons/react/dist/ssr/Camera";
import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr/CaretDown";
import { CaretUpIcon } from "@phosphor-icons/react/dist/ssr/CaretUp";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { DotsThreeVerticalIcon } from "@phosphor-icons/react/dist/ssr/DotsThreeVertical";
import { EyeIcon } from "@phosphor-icons/react/dist/ssr/Eye";
import { EyeSlashIcon } from "@phosphor-icons/react/dist/ssr/EyeSlash";
import { ImageIcon } from "@phosphor-icons/react/dist/ssr/Image";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/ssr/PencilSimple";
import { PlusIcon } from "@phosphor-icons/react/dist/ssr/Plus";
import { TrashIcon } from "@phosphor-icons/react/dist/ssr/Trash";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";

type Toast = { kind: "ok" | "err"; text: string } | null;
type Item = CategoryWithItems["items"][number];

const SAVE_FAILED = "تعذّر الحفظ. تأكد من الاتصال وحاول مرة ثانية.";

// Arabic-tolerant search: ignore tashkeel/tatweel and the common letter variants.
const norm = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();

// Same columns for the table head and every row at lg.
const COLS = "lg:grid-cols-[minmax(0,1fr)_8.5rem_5rem_6rem]";
const smallIconBtn =
  "inline-flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/[0.08] disabled:opacity-30";

function priceText(it: Item) {
  if (it.variants.length === 0) return "بدون سعر";
  if (it.variants.length === 1) return sar(it.variants[0].price);
  return `من ${sar(Math.min(...it.variants.map((v) => Number(v.price))))}`;
}

export default function MenuEditor({
  restaurantId,
  initial,
}: {
  restaurantId: string;
  initial: CategoryWithItems[];
}) {
  const router = useRouter();
  const sb = createClient();
  const ask = useAsk();
  const [toast, setToast] = useState<Toast>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  const [, startTransition] = useTransition();
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [addItemFor, setAddItemFor] = useState<string | null>(null);
  const [unsplashItemId, setUnsplashItemId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selId, setSelId] = useState<string | null>(initial[0]?.id ?? null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [catMenu, setCatMenu] = useState<string | null>(null);
  const [sorting, setSorting] = useState(false);
  // Switch flips at once; the server value takes over after the refresh.
  const [shown, setShown] = useState<Record<string, boolean>>({});

  function notify(kind: "ok" | "err", text: string) {
    clearTimeout(toastTimer.current);
    setToast({ kind, text });
    toastTimer.current = setTimeout(() => setToast(null), kind === "err" ? 6000 : 3000);
  }

  // Raw Supabase errors are English and technical: log them, show Arabic.
  function fail(error: unknown, text = SAVE_FAILED) {
    if (error) console.error(error);
    notify("err", text);
  }

  function refresh() {
    startTransition(() => router.refresh());
  }

  // ---- Category mutations -------------------------------------------------
  async function renameCategory(catId: string, current: string) {
    const v = await ask.form({
      title: "تعديل اسم الفئة",
      fields: [{ name: "name", label: "اسم الفئة", defaultValue: current }],
      submitLabel: "حفظ",
    });
    if (!v || v.name === current) return;
    const { error } = await sb.from("menu_categories").update({ name_ar: v.name }).eq("id", catId);
    if (error) fail(error);
    else { notify("ok", "تم حفظ الاسم"); refresh(); }
  }

  async function toggleCategoryActive(catId: string, current: boolean) {
    const { error } = await sb.from("menu_categories").update({ is_active: !current }).eq("id", catId);
    if (error) fail(error);
    else { notify("ok", current ? "الفئة مخفية عن العملاء" : "الفئة ظاهرة للعملاء"); refresh(); }
  }

  async function deleteCategory(catId: string, name: string) {
    const ok = await ask.confirm({
      title: `حذف فئة «${name}»؟`,
      body: "تنحذف معها كل أصنافها ولا يمكن التراجع. لإيقافها مؤقتاً استخدم «إخفاء».",
      confirmLabel: "احذف الفئة",
      danger: true,
    });
    if (!ok) return;
    const { error } = await sb.from("menu_categories").delete().eq("id", catId);
    if (error) fail(error, "تعذّر حذف الفئة. حاول مرة ثانية.");
    else { notify("ok", "حُذفت الفئة"); refresh(); }
  }

  async function reorderCategories(fromIdx: number, toIdx: number) {
    if (fromIdx === toIdx) return;
    const ids = initial.map((c) => c.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    const results = await Promise.all(
      ids.map((id, i) => sb.from("menu_categories").update({ sort: i + 1 }).eq("id", id))
    );
    const err = results.find((r) => r.error);
    if (err?.error) fail(err.error, "تعذّر حفظ الترتيب. حاول مرة ثانية.");
    refresh();
  }

  async function reorderItems(catItems: Item[], fromIdx: number, toIdx: number) {
    if (fromIdx === toIdx) return;
    const ids = catItems.map((it) => it.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    const results = await Promise.all(
      ids.map((id, i) => sb.from("menu_items").update({ sort: i + 1 }).eq("id", id))
    );
    const err = results.find((r) => r.error);
    if (err?.error) fail(err.error, "تعذّر حفظ الترتيب. حاول مرة ثانية.");
    refresh();
  }

  // ---- Item mutations -----------------------------------------------------
  async function toggleItemActive(itemId: string, current: boolean) {
    setShown((s) => ({ ...s, [itemId]: !current }));
    const { error } = await sb.from("menu_items").update({ is_active: !current }).eq("id", itemId);
    if (error) {
      setShown((s) => ({ ...s, [itemId]: current }));
      fail(error);
    } else { notify("ok", current ? "الصنف مخفي عن العملاء" : "الصنف ظاهر للعملاء"); refresh(); }
  }

  async function deleteItem(itemId: string, name: string) {
    const ok = await ask.confirm({
      title: `حذف «${name}»؟`,
      body: "لا يمكن التراجع. لإيقاف الصنف مؤقتاً أطفئ «ظاهر للعملاء».",
      confirmLabel: "احذف الصنف",
      danger: true,
    });
    if (!ok) return;
    const { error } = await sb.from("menu_items").delete().eq("id", itemId);
    if (error) fail(error, "تعذّر حذف الصنف. حاول مرة ثانية.");
    else { setDetailId(null); notify("ok", "حُذف الصنف"); refresh(); }
  }

  async function uploadImage(itemId: string, file: File) {
    if (file.size > 10 * 1024 * 1024) {
      notify("err", "حجم الصورة أكبر من 10 ميغا");
      return;
    }
    if (!file.type.startsWith("image/")) {
      notify("err", "الملف يجب أن يكون صورة");
      return;
    }
    notify("ok", "جاري تجهيز الصورة…");
    let optimized: File;
    try {
      optimized = await optimizeImage(file);
    } catch {
      if (file.size > 1.5 * 1024 * 1024) {
        notify("err", "تعذّر ضغط الصورة. جرّب صورة أصغر من 1.5 ميغا");
        return;
      }
      optimized = file;
    }
    const ext = optimized.type === "image/webp" ? "webp" : optimized.type === "image/png" ? "png" : "jpg";
    const path = `${restaurantId}/${itemId}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: upErr } = await sb.storage
      .from("menu-images")
      .upload(path, optimized, { upsert: true, contentType: optimized.type });
    if (upErr) return fail(upErr, "تعذّر رفع الصورة. حاول مرة ثانية.");
    const { data } = sb.storage.from("menu-images").getPublicUrl(path);
    const { error: updateErr } = await sb.from("menu_items").update({ image_url: data.publicUrl }).eq("id", itemId);
    if (updateErr) return fail(updateErr);
    notify("ok", "تم تحديث الصورة");
    refresh();
  }

  async function uploadFromUnsplash(itemId: string, url: string) {
    setUnsplashItemId(null);
    notify("ok", "جاري تحميل الصورة وتجهيزها…");
    try {
      const optimized = await fetchAndOptimize(url);
      const path = `${restaurantId}/${itemId}-${Math.random().toString(36).slice(2, 8)}.webp`;
      const { error: upErr } = await sb.storage
        .from("menu-images")
        .upload(path, optimized, { upsert: true, contentType: "image/webp" });
      if (upErr) return fail(upErr, "تعذّر رفع الصورة. حاول مرة ثانية.");
      const { data } = sb.storage.from("menu-images").getPublicUrl(path);
      const { error } = await sb.from("menu_items").update({ image_url: data.publicUrl }).eq("id", itemId);
      if (error) return fail(error);
      notify("ok", "تم تحديث الصورة");
      refresh();
    } catch (e) {
      fail(e, "تعذّر تحميل الصورة. جرّب صورة ثانية.");
    }
  }

  async function removeImage(itemId: string) {
    const ok = await ask.confirm({
      title: "إزالة صورة الصنف؟",
      body: "يظهر الصنف للعملاء بدون صورة إلى أن تضيف صورة جديدة.",
      confirmLabel: "أزل الصورة",
      danger: true,
    });
    if (!ok) return;
    const { error } = await sb.from("menu_items").update({ image_url: null }).eq("id", itemId);
    if (error) fail(error);
    else { notify("ok", "أُزيلت الصورة"); refresh(); }
  }

  // ---- Nutrition fields ---------------------------------------------------
  async function updateNutrition(itemId: string, field: string, value: unknown): Promise<boolean> {
    const { error } = await sb.from("menu_items").update({ [field]: value }).eq("id", itemId);
    if (error) fail(error);
    else notify("ok", "تم الحفظ");
    return !error;
  }

  // Text fields: saved on blur, only when the text actually changed.
  async function saveText(
    itemId: string,
    field: "name_ar" | "description_ar" | "description_en" | "name_en",
    input: HTMLInputElement | HTMLTextAreaElement,
    prev: string | null
  ) {
    const saved = input.dataset.saved ?? prev ?? "";
    const v = input.value.trim();
    if (v === saved.trim()) return;
    if (field === "name_ar" && !v) {
      input.value = saved;
      notify("err", "اسم الصنف مطلوب، رجّعنا الاسم السابق");
      return;
    }
    if (await updateNutrition(itemId, field, v || null)) {
      input.dataset.saved = v;
      refresh();
    }
  }

  async function toggleAllergen(itemId: string, current: string[] | null, key: string) {
    const arr = current ?? [];
    const next = arr.includes(key) ? arr.filter((a) => a !== key) : [...arr, key];
    await updateNutrition(itemId, "allergens_json", next.length > 0 ? next : null);
    refresh();
  }

  // ---- Variant mutations --------------------------------------------------
  // Inputs here are uncontrolled, so the props can lag behind what was just
  // saved. The input remembers its last saved value in data-saved.
  async function updatePrice(variantId: string, input: HTMLInputElement, initialPrice: number) {
    const saved = Number(input.dataset.saved ?? initialPrice);
    const raw = input.value.trim();
    const price = Number(raw);
    if (raw === "" || !Number.isFinite(price) || price < 0) {
      input.value = String(saved);
      notify("err", raw === "" ? "السعر مطلوب، رجّعنا السعر السابق" : "سعر غير صحيح");
      return;
    }
    if (price === saved) return;
    const { error } = await sb.from("menu_item_variants").update({ price }).eq("id", variantId);
    if (error) return fail(error);
    input.dataset.saved = String(price);
    notify("ok", "تم حفظ السعر");
    refresh();
  }

  async function renameVariant(variantId: string, current: string) {
    const v = await ask.form({
      title: "تعديل اسم الحجم",
      fields: [{ name: "label", label: "اسم الحجم أو النوع", defaultValue: current }],
      submitLabel: "حفظ",
    });
    if (!v || v.label === current) return;
    const { error } = await sb.from("menu_item_variants").update({ variant_label_ar: v.label }).eq("id", variantId);
    if (error) fail(error);
    else { notify("ok", "تم حفظ الاسم"); refresh(); }
  }

  async function deleteVariant(variantId: string, label: string) {
    const ok = await ask.confirm({
      title: `حذف «${label}»؟`,
      body: "يختفي هذا الحجم وسعره من القائمة.",
      confirmLabel: "احذف",
      danger: true,
    });
    if (!ok) return;
    const { error } = await sb.from("menu_item_variants").delete().eq("id", variantId);
    if (error) fail(error);
    else { notify("ok", "حُذف"); refresh(); }
  }

  async function addVariant(itemId: string, existingCount: number) {
    const v = await ask.form({
      title: "إضافة حجم أو نوع",
      fields: [
        { name: "label", label: "الاسم", placeholder: "مثل: وسط، كبير، علبة" },
        { name: "price", label: "السعر بالريال", type: "number", placeholder: "0" },
      ],
      submitLabel: "أضف",
      validate: (x) => {
        const p = Number(x.price);
        return Number.isFinite(p) && p >= 0 ? null : "السعر غير صحيح";
      },
    });
    if (!v) return;
    const label = v.label;
    const key = label.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_؀-ۿ]/g, "") || `v_${Date.now()}`;
    const { error } = await sb.from("menu_item_variants").insert({
      menu_item_id: itemId,
      variant_key: key,
      variant_label_ar: label,
      price: Number(v.price),
      sort: existingCount + 1,
    });
    if (error) fail(error);
    else { notify("ok", "أُضيف الحجم"); refresh(); }
  }

  // ---- Selection + search ---------------------------------------------------
  const sel = initial.find((c) => c.id === selId) ?? initial[0];
  const selIdx = sel ? initial.indexOf(sel) : -1;
  const q = norm(query);
  const searching = q.length > 0;
  const results = useMemo(
    () =>
      searching
        ? initial
            .map((c) => ({ ...c, items: c.items.filter((it) => norm(it.name_ar).includes(q) || norm(it.name_en).includes(q)) }))
            .filter((c) => c.items.length > 0)
        : [],
    [initial, q, searching]
  );
  const matchCount = results.reduce((n, c) => n + c.items.length, 0);
  const allItems = initial.flatMap((c) => c.items);
  const detail = detailId ? allItems.find((it) => it.id === detailId) : undefined;
  const menuCat = catMenu ? initial.find((c) => c.id === catMenu) : undefined;
  const isShown = (it: Item) => shown[it.id] ?? it.is_active;

  function pick(id: string) {
    setSelId(id);
    setQuery("");
    setSorting(false);
  }

  const toastEl = (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(10rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 md:bottom-24 lg:bottom-6">
      {toast && (
        <p
          role={toast.kind === "err" ? "alert" : "status"}
          className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${
            toast.kind === "ok" ? "bg-on-surface text-surface" : "bg-error text-on-primary"
          }`}
        >
          {toast.text}
          <button type="button" onClick={() => setToast(null)} aria-label="إغلاق التنبيه" className="-me-1 rounded-full p-1.5 hover:bg-surface/10">
            <XIcon size={16} aria-hidden />
          </button>
        </p>
      )}
    </div>
  );

  return (
    // Bottom padding keeps the last row clear of the floating button on phones.
    <div className="space-y-4 pb-16 lg:pb-0">
      {initial.length > 0 && (
        <div className="flex items-center gap-3">
          <div className="relative min-w-0 flex-1">
            <MagnifyingGlassIcon
              size={22}
              aria-hidden
              className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-on-surface-variant"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="ابحث عن صنف"
              placeholder="ابحث عن صنف في كل المنيو"
              className="h-14 w-full rounded-full bg-surface-high pe-5 ps-12 text-base text-on-surface outline-none transition placeholder:text-on-surface-variant focus:bg-surface-lowest focus:shadow-[inset_0_0_0_2px_rgb(var(--md-primary))]"
            />
          </div>
          <div className="hidden lg:block">
            <button type="button" onClick={() => setAddItemFor(sel?.id ?? "*")} className={btn("primary")}>
              <PlusIcon size={20} weight="bold" aria-hidden />
              أضف صنف
            </button>
          </div>
        </div>
      )}

      {initial.length === 0 && (
        <EmptyState
          title="ما فيه فئات بعد"
          body="ابدأ بفئة مثل «المشروبات» أو «الأطباق الرئيسية»، ثم أضف أصنافها."
          action={
            <button type="button" onClick={() => setShowAddCategory(true)} className={btn("primary")}>
              إضافة فئة
            </button>
          }
        />
      )}

      {initial.length > 0 && (
        <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          {/* Category pane (lg) */}
          <aside aria-label="الفئات" className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] overflow-y-auto [scrollbar-width:thin] lg:block">
            <div className="flex items-center justify-between ps-4">
              <h2 className="font-display text-lg font-bold">الفئات</h2>
              <button type="button" onClick={() => setShowAddCategory(true)} aria-label="إضافة فئة" className={iconBtn}>
                <PlusIcon size={22} aria-hidden />
              </button>
            </div>
            <ul className="mt-1 space-y-1 pb-2">
              {initial.map((c) => {
                const on = !searching && c.id === sel?.id;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => pick(c.id)}
                      aria-current={on ? "true" : undefined}
                      className={`flex h-12 w-full items-center gap-2 rounded-full px-4 text-start text-sm transition ${
                        on
                          ? "bg-secondary-container font-bold text-on-secondary-container"
                          : "text-on-surface-variant hover:bg-on-surface/[0.08] hover:text-on-surface"
                      }`}
                    >
                      {!c.is_active && <EyeSlashIcon size={16} aria-label="مخفية" className="shrink-0" />}
                      <span className="min-w-0 flex-1 truncate">{c.name_ar}</span>
                      <span className="tabular-nums">{c.items.length}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          <div className="min-w-0 space-y-4">
            {/* Category chips (below lg) */}
            {!searching && (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:-mx-8 md:px-8 lg:hidden">
                {initial.map((c) => {
                  const on = c.id === sel?.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => pick(c.id)}
                      aria-pressed={on}
                      className={`inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition ${
                        on
                          ? "bg-secondary-container text-on-secondary-container"
                          : "border border-outline-variant text-on-surface-variant hover:bg-on-surface/[0.08]"
                      }`}
                    >
                      {on && <CheckIcon size={16} weight="bold" aria-hidden />}
                      {!c.is_active && <EyeSlashIcon size={16} aria-label="مخفية" />}
                      {c.name_ar}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowAddCategory(true)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-dashed border-outline px-3 text-sm font-semibold text-on-surface-variant hover:bg-on-surface/[0.08]"
                >
                  <PlusIcon size={16} aria-hidden />
                  فئة
                </button>
              </div>
            )}

            <p role="status" className={searching ? "text-sm text-on-surface-variant" : "sr-only"}>
              {searching ? `${matchCount} صنف يطابق البحث` : ""}
            </p>

            {searching ? (
              results.length === 0 ? (
                <EmptyState title="ما لقينا صنف بهذا الاسم" body="جرّب جزءاً من الاسم، أو اكتبه بالإنجليزي." />
              ) : (
                results.map((c) => (
                  <section key={c.id}>
                    <h2 className="px-1 pb-2 text-sm font-bold text-primary">
                      {c.name_ar} <span className="font-normal text-on-surface-variant">· {c.items.length}</span>
                    </h2>
                    {itemList(c.items, false)}
                  </section>
                ))
              )
            ) : (
              sel && (
                <section>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-display text-xl font-bold lg:text-[28px] lg:leading-tight">{sel.name_ar}</h2>
                      <p className="text-sm text-on-surface-variant">
                        <span className="tabular-nums">{sel.items.length}</span> صنف
                        {!sel.is_active && " · مخفية عن العملاء"}
                      </p>
                    </div>
                    {sorting ? (
                      <button type="button" onClick={() => setSorting(false)} className={btn("tonal", "sm")}>
                        <CheckIcon size={18} weight="bold" aria-hidden />
                        تم الترتيب
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCatMenu(sel.id)}
                        aria-label={`خيارات فئة ${sel.name_ar}`}
                        aria-haspopup="dialog"
                        className={iconBtn}
                      >
                        <DotsThreeVerticalIcon size={24} weight="bold" aria-hidden />
                      </button>
                    )}
                  </div>
                  <div className="mt-3">
                    {sel.items.length === 0 ? (
                      <EmptyState
                        title="ما فيه أصناف في هذه الفئة"
                        action={
                          <button type="button" onClick={() => setAddItemFor(sel.id)} className={btn("primary")}>
                            <PlusIcon size={20} weight="bold" aria-hidden />
                            أضف صنف
                          </button>
                        }
                      />
                    ) : (
                      itemList(sel.items, sorting)
                    )}
                  </div>
                </section>
              )
            )}
          </div>
        </div>
      )}

      {/* Floating add button (phones and tablets; lg has it next to the search). */}
      {initial.length > 0 && (
        <button
          type="button"
          onClick={() => setAddItemFor(sel?.id ?? "*")}
          className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] end-4 z-20 inline-flex h-14 items-center gap-2 rounded-2xl bg-primary-container px-5 font-bold text-on-primary-container shadow-lg transition hover:bg-primary active:scale-[0.98] md:bottom-6 lg:hidden"
        >
          <PlusIcon size={22} weight="bold" aria-hidden />
          أضف صنف
        </button>
      )}

      {/* An open sheet sits in the top layer, so the toast goes inside it. */}
      {!detail && !menuCat && toastEl}

      {ask.ui}

      {menuCat && categoryMenu(menuCat)}
      {detail && itemSheet(detail)}

      {showAddCategory && (
        <AddCategoryModal
          restaurantId={restaurantId}
          nextSort={initial.length + 1}
          onClose={() => setShowAddCategory(false)}
          onCreated={(msg) => {
            setShowAddCategory(false);
            notify("ok", msg);
            refresh();
          }}
        />
      )}

      {addItemFor && (
        <AddItemModal
          restaurantId={restaurantId}
          categories={initial.map((c) => ({ id: c.id, name_ar: c.name_ar }))}
          defaultCategoryId={addItemFor === "*" ? undefined : addItemFor}
          onClose={() => setAddItemFor(null)}
          onCreated={(msg) => {
            setAddItemFor(null);
            notify("ok", msg);
            refresh();
          }}
        />
      )}

      {unsplashItemId && (
        <UnsplashPicker
          onPick={(url) => uploadFromUnsplash(unsplashItemId, url)}
          onClose={() => setUnsplashItemId(null)}
        />
      )}
    </div>
  );

  // Plain render functions, not components: a component declared in here
  // would be a new type on every render and remount, losing focus and
  // half-typed prices.

  function itemList(items: Item[], reorder: boolean) {
    return (
      <div className="overflow-hidden rounded-3xl bg-surface-lowest">
        <div aria-hidden className={`hidden items-center gap-4 border-b border-outline-variant px-4 py-3 text-xs font-bold text-on-surface-variant lg:grid ${COLS}`}>
          <span className="ps-16">الصنف</span>
          <span>السعر</span>
          <span>السعرات</span>
          <span>{reorder ? "الترتيب" : "ظاهر"}</span>
        </div>
        <ul className="divide-y divide-outline-variant">
          {items.map((it, i) => itemRow(it, reorder, i, items))}
        </ul>
      </div>
    );
  }

  function itemRow(it: Item, reorder: boolean, i: number, items: Item[]) {
    const on = isShown(it);
    const one = it.variants.length === 1 ? it.variants[0] : null;
    return (
      <li key={it.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-1.5 pe-1 ps-2 lg:gap-4 lg:px-4 ${COLS}`}>
        <button
          type="button"
          onClick={() => setDetailId(it.id)}
          className="group flex min-w-0 items-center gap-3 rounded-2xl p-1 text-start transition hover:bg-on-surface/[0.04]"
        >
          {it.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.image_url} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover lg:h-12 lg:w-12" />
          ) : (
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-surface-high text-on-surface-variant lg:h-12 lg:w-12">
              <ImageIcon size={22} aria-hidden />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className={`block truncate font-bold ${on ? "text-on-surface" : "text-on-surface-variant"}`}>{it.name_ar}</span>
            <span className="block truncate text-sm text-on-surface-variant lg:hidden">
              <span className={`tabular-nums ${it.variants.length === 0 ? "text-error" : ""}`}>{priceText(it)}</span>
              {it.calories_kcal != null && <span className="tabular-nums"> · {it.calories_kcal} سعرة</span>}
              {!on && " · مخفي"}
            </span>
          </span>
          <PencilSimpleIcon size={18} aria-hidden className="hidden shrink-0 text-outline group-hover:text-on-surface-variant lg:block" />
          <span className="sr-only">تعديل {it.name_ar}</span>
        </button>

        <div className="hidden lg:block">
          {one ? (
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.5"
                min={0}
                inputMode="decimal"
                dir="ltr"
                defaultValue={Number(one.price)}
                aria-label={`سعر ${it.name_ar} بالريال`}
                onBlur={(e) => updatePrice(one.id, e.currentTarget, Number(one.price))}
                className="h-10 w-20 rounded-lg border border-outline-variant bg-surface-lowest px-3 text-base tabular-nums outline-none transition focus:border-primary focus:shadow-[inset_0_0_0_1px_rgb(var(--md-primary))]"
              />
              <span className="text-sm text-on-surface-variant">ر.س</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDetailId(it.id)}
              className={`text-sm font-semibold underline decoration-outline-variant underline-offset-4 hover:decoration-current ${it.variants.length === 0 ? "text-error" : "text-on-surface"}`}
            >
              {it.variants.length === 0 ? "أضف سعراً" : `${it.variants.length} أحجام`}
            </button>
          )}
        </div>
        <div className="hidden text-sm tabular-nums text-on-surface-variant lg:block">{it.calories_kcal ?? "—"}</div>

        {reorder ? (
          <div className="flex">
            <button type="button" onClick={() => reorderItems(items, i, i - 1)} disabled={i === 0} aria-label={`رفع ${it.name_ar}`} className={smallIconBtn}>
              <CaretUpIcon size={20} aria-hidden />
            </button>
            <button type="button" onClick={() => reorderItems(items, i, i + 1)} disabled={i === items.length - 1} aria-label={`خفض ${it.name_ar}`} className={smallIconBtn}>
              <CaretDownIcon size={20} aria-hidden />
            </button>
          </div>
        ) : (
          <Switch checked={on} onChange={() => toggleItemActive(it.id, on)} label={`ظاهر للعملاء: ${it.name_ar}`} />
        )}
      </li>
    );
  }

  function categoryMenu(c: CategoryWithItems) {
    const ci = initial.indexOf(c);
    const close = () => setCatMenu(null);
    const action = (I: Icon, label: string, run: () => void, opts: { disabled?: boolean; danger?: boolean } = {}) => (
      <button
        type="button"
        disabled={opts.disabled}
        onClick={() => {
          close();
          run();
        }}
        className={`flex h-14 w-full items-center gap-4 rounded-full px-4 text-start text-sm font-semibold transition hover:bg-on-surface/[0.08] disabled:pointer-events-none disabled:opacity-40 ${
          opts.danger ? "text-error" : "text-on-surface"
        }`}
      >
        <I size={22} aria-hidden />
        {label}
      </button>
    );
    return (
      <Modal title={c.name_ar} onClose={close} width="24rem">
        <div className="px-3 pb-4">
          {action(PlusIcon, "أضف صنفاً لهذه الفئة", () => setAddItemFor(c.id))}
          {action(PencilSimpleIcon, "تعديل الاسم", () => renameCategory(c.id, c.name_ar))}
          {action(c.is_active ? EyeSlashIcon : EyeIcon, c.is_active ? "إخفاء عن العملاء" : "إظهار للعملاء", () =>
            toggleCategoryActive(c.id, c.is_active)
          )}
          {action(ArrowsDownUpIcon, "ترتيب الأصناف", () => setSorting(true), { disabled: c.items.length < 2 })}
          {action(CaretUpIcon, "نقل الفئة للأعلى", () => reorderCategories(ci, ci - 1), { disabled: ci === 0 })}
          {action(CaretDownIcon, "نقل الفئة للأسفل", () => reorderCategories(ci, ci + 1), { disabled: ci === initial.length - 1 })}
          {action(TrashIcon, "حذف الفئة", () => deleteCategory(c.id, c.name_ar), { danger: true })}
        </div>
        {toastEl}
      </Modal>
    );
  }

  function itemSheet(it: Item) {
    const on = isShown(it);
    const section = "space-y-3";
    const heading = "font-display text-base font-bold";
    return (
      <Modal key={it.id} sheet title={it.name_ar} onClose={() => setDetailId(null)}>
        <div className="space-y-7 px-5 pb-10 pt-2">
          {/* Photo */}
          <div>
            <div className="aspect-[4/3] overflow-hidden rounded-3xl bg-surface-high">
              {it.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.image_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full place-items-center text-on-surface-variant">
                  <div className="text-center text-sm">
                    <ImageIcon size={40} aria-hidden className="mx-auto" />
                    <p className="mt-2">ما فيه صورة لهذا الصنف</p>
                  </div>
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <label className={`${btn("tonal", "sm")} cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary`}>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadImage(it.id, f);
                    e.target.value = "";
                  }}
                />
                <CameraIcon size={18} aria-hidden />
                {it.image_url ? "تغيير الصورة" : "رفع صورة"}
              </label>
              <button type="button" onClick={() => setUnsplashItemId(it.id)} className={btn("secondary", "sm")}>
                <MagnifyingGlassIcon size={18} aria-hidden />
                ابحث عن صورة
              </button>
              {it.image_url && (
                <button type="button" onClick={() => removeImage(it.id)} className={btn("ghost", "sm")}>
                  إزالة
                </button>
              )}
            </div>
          </div>

          {/* Visible */}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-lowest py-1 pe-1 ps-4">
            <div>
              <div className="font-semibold">ظاهر للعملاء</div>
              <div className="text-sm text-on-surface-variant">{on ? "يظهر في المنيو" : "مخفي عن المنيو"}</div>
            </div>
            <Switch checked={on} onChange={() => toggleItemActive(it.id, on)} label="ظاهر للعملاء" />
          </div>

          {/* Name + prices */}
          <div className={section}>
            <div>
              <label htmlFor={`name-ar-${it.id}`} className={labelCls}>اسم الصنف</label>
              <input
                id={`name-ar-${it.id}`}
                dir="rtl"
                defaultValue={it.name_ar}
                onBlur={(e) => saveText(it.id, "name_ar", e.currentTarget, it.name_ar)}
                className={inputCls}
              />
            </div>
            <fieldset>
              <legend className={labelCls}>الأسعار</legend>
              <div className="space-y-2">
                {it.variants.map((v) => {
                  const label = v.variant_label_ar || "السعر";
                  return (
                    <div key={v.id} className="flex items-center gap-2 rounded-2xl bg-surface-lowest py-1.5 pe-1.5 ps-4">
                      <button
                        type="button"
                        onClick={() => renameVariant(v.id, v.variant_label_ar || "")}
                        aria-label={`تعديل اسم ${label}`}
                        className="min-w-0 flex-1 truncate text-start text-sm font-semibold hover:text-primary"
                      >
                        {label}
                      </button>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        inputMode="decimal"
                        dir="ltr"
                        defaultValue={Number(v.price)}
                        aria-label={`سعر ${label} بالريال`}
                        onBlur={(e) => updatePrice(v.id, e.currentTarget, Number(v.price))}
                        className="h-11 w-24 rounded-xl border border-outline-variant bg-surface-lowest px-3 text-base tabular-nums outline-none transition focus:border-primary focus:shadow-[inset_0_0_0_1px_rgb(var(--md-primary))]"
                      />
                      <span className="text-sm text-on-surface-variant">ر.س</span>
                      <button type="button" onClick={() => deleteVariant(v.id, label)} aria-label={`حذف ${label}`} className={smallIconBtn}>
                        <XIcon size={18} aria-hidden />
                      </button>
                    </div>
                  );
                })}
                <button type="button" onClick={() => addVariant(it.id, it.variants.length)} className={btn("secondary", "sm")}>
                  <PlusIcon size={18} aria-hidden />
                  حجم أو نوع
                </button>
              </div>
            </fieldset>
          </div>

          {/* Description / English */}
          <div className={section}>
            <h2 className={heading}>الوصف</h2>
            <div>
              <label htmlFor={`desc-ar-${it.id}`} className={labelCls}>الوصف بالعربية</label>
              <textarea
                id={`desc-ar-${it.id}`}
                dir="rtl"
                rows={2}
                defaultValue={it.description_ar ?? ""}
                onBlur={(e) => saveText(it.id, "description_ar", e.currentTarget, it.description_ar)}
                className={`${inputCls} h-auto py-3`}
                placeholder="مثال: قطعة دجاج مقلية مع خس وطماطم وصوص خاص"
              />
            </div>
            <div>
              <label htmlFor={`name-en-${it.id}`} className={labelCls}>الاسم بالإنجليزية</label>
              <input
                id={`name-en-${it.id}`}
                dir="ltr"
                defaultValue={it.name_en ?? ""}
                onBlur={(e) => saveText(it.id, "name_en", e.currentTarget, it.name_en)}
                className={inputCls}
                placeholder="e.g., Chicken Burger"
              />
            </div>
            <div>
              <label htmlFor={`desc-en-${it.id}`} className={labelCls}>الوصف بالإنجليزية</label>
              <textarea
                id={`desc-en-${it.id}`}
                dir="ltr"
                rows={2}
                defaultValue={it.description_en ?? ""}
                onBlur={(e) => saveText(it.id, "description_en", e.currentTarget, it.description_en)}
                className={`${inputCls} h-auto py-3`}
                placeholder="e.g., Crispy fried chicken with lettuce and tomato"
              />
            </div>
            <p className="text-sm text-on-surface-variant">يُحفظ تلقائياً عند الخروج من الخانة.</p>
          </div>

          {/* Nutrition (SFDA) */}
          <div className={section}>
            <h2 className={heading}>القيم الغذائية</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  ["calories_kcal", "السعرات", it.calories_kcal, "مثال: 350"],
                  ["sodium_mg", "الصوديوم (ملغ)", it.sodium_mg, "مثال: 1500"],
                  ["caffeine_mg", "الكافيين (ملغ)", it.caffeine_mg, "للمشروبات"],
                ] as const
              ).map(([field, label, value, ph]) => (
                <div key={field}>
                  <label htmlFor={`${field}-${it.id}`} className={labelCls}>{label}</label>
                  <input
                    id={`${field}-${it.id}`}
                    type="number"
                    min="0"
                    inputMode="numeric"
                    dir="ltr"
                    defaultValue={value ?? ""}
                    onBlur={async (e) => {
                      const input = e.currentTarget;
                      if (input.value === (input.dataset.saved ?? String(value ?? ""))) return;
                      const ok = await updateNutrition(it.id, field, input.value ? Number(input.value) : null);
                      if (ok) {
                        input.dataset.saved = input.value;
                        refresh();
                      }
                    }}
                    className={inputCls}
                    placeholder={ph}
                  />
                </div>
              ))}
            </div>
            <fieldset>
              <legend className={labelCls}>مسببات الحساسية (هيئة الغذاء والدواء)</legend>
              <div className="flex flex-wrap gap-2">
                {ALLERGENS.map((a) => {
                  const active = (it.allergens_json ?? []).includes(a.key);
                  return (
                    <button
                      key={a.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleAllergen(it.id, it.allergens_json, a.key)}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition ${
                        active
                          ? "bg-secondary-container text-on-secondary-container"
                          : "border border-outline-variant text-on-surface-variant hover:bg-on-surface/[0.08]"
                      }`}
                    >
                      {active && <CheckIcon size={16} weight="bold" aria-hidden />}
                      {a.label_ar}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* Modifiers */}
          <details className="group rounded-2xl bg-surface-lowest" open={!!it.modifiers_json}>
            <summary className="flex h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-display text-base font-bold [&::-webkit-details-marker]:hidden">
              <span>
                الإضافات
                <span className="ms-2 font-sans text-sm font-normal text-on-surface-variant">
                  {it.modifiers_json ? "مفعّلة" : "اختيارية: جبن إضافي، بدون بصل…"}
                </span>
              </span>
              <CaretDownIcon size={20} aria-hidden className="shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-4">
              <ModifiersPanel
                itemId={it.id}
                initial={it.modifiers_json}
                onSaved={() => { notify("ok", "تم حفظ الإضافات"); refresh(); }}
                onError={(msg) => fail(msg)}
              />
            </div>
          </details>

          <button type="button" onClick={() => deleteItem(it.id, it.name_ar)} className={btn("danger")}>
            <TrashIcon size={18} aria-hidden />
            حذف الصنف
          </button>
        </div>
        {toastEl}
      </Modal>
    );
  }
}
