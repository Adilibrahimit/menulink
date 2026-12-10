import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase-server";
import DashboardChart from "./dashboard-chart";
import { Card, EmptyState, Notice, PageHeader, Stat, btn } from "./_ui/kit";
import { SEGMENT_AR } from "./_lib/segments";
import { dateTimeAr, num, riyadhDay, riyadhMidnightISO, sar } from "./_lib/format";
import { ArrowSquareOutIcon } from "@phosphor-icons/react/dist/ssr/ArrowSquareOut";
import { NotePencilIcon } from "@phosphor-icons/react/dist/ssr/NotePencil";
import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { ReceiptIcon } from "@phosphor-icons/react/dist/ssr/Receipt";
import type { ReactNode } from "react";

// Buttons on the red summary card.
const ON_RED =
  "inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-surface-lowest px-6 text-sm font-bold text-primary transition hover:bg-surface-low active:scale-[0.98]";
const ON_RED_OUTLINE =
  "inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-on-primary-container/50 px-6 text-sm font-bold text-on-primary-container transition hover:bg-on-primary-container/10 active:scale-[0.98]";

/** The red summary card at the top of the home page: two real numbers and the next actions. */
function Hero({ big, bigLabel, small, smallLabel, children }: { big: string; bigLabel: string; small: string; smallLabel: string; children: ReactNode }) {
  return (
    <section className="rounded-[28px] bg-primary-container p-6 text-on-primary-container md:p-8">
      <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
        <div>
          <div className="font-display text-5xl font-extrabold leading-none tabular-nums md:text-6xl">{big}</div>
          <div className="mt-2 text-sm opacity-85">{bigLabel}</div>
        </div>
        <div>
          <div className="font-display text-3xl font-extrabold leading-none tabular-nums">{small}</div>
          <div className="mt-2 text-sm opacity-85">{smallLabel}</div>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

type HealthItem = {
  id: string;
  name_ar: string;
  image_url: string | null;
  is_active: boolean;
  menu_item_variants: { price: number | string | null }[] | null;
};

export default async function DashboardPage() {
  const me = await requireAdmin();
  const sb = createClient();
  const rid = me.restaurant_id;
  // Menu views are readable by the owner only (qr_scan_events_owner_read).
  const isOwner = me.role === "restaurant_owner";

  const [{ data: restaurant }, { data: menuItems, error: menuError }, { data: visits }] = await Promise.all([
    sb.from("restaurants").select("slug, name, display_only_mode").eq("id", rid).single(),
    sb.from("menu_items").select("id, name_ar, image_url, is_active, menu_item_variants(price)").eq("restaurant_id", rid),
    isOwner
      ? sb.from("v_tenant_engagement").select("views_30d, device_days_30d, last_visit_at").eq("restaurant_id", rid).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const displayOnly = (restaurant as { display_only_mode?: boolean } | null)?.display_only_mode === true;
  const menuUrl = restaurant?.slug ? `/m/${restaurant.slug}` : null;

  const editMenu = (
    <Link href="/admin/menu" className={ON_RED}>
      <NotePencilIcon size={20} aria-hidden />
      عدّل المنيو
    </Link>
  );
  const viewMenu = menuUrl && (
    <a href={menuUrl} target="_blank" rel="noopener" className={ON_RED_OUTLINE}>
      <ArrowSquareOutIcon size={20} aria-hidden />
      افتح المنيو كما يراه العميل
    </a>
  );
  const shownItems = ((menuItems ?? []) as HealthItem[]).filter((i) => i.is_active);
  const noPhoto = shownItems.filter((i) => !i.image_url).length;

  // A failed read must not look like an empty menu.
  if (menuError) console.error(menuError);
  const health = menuError ? (
    <Notice tone="error" title="تعذّر قراءة القائمة">حدّث الصفحة بعد قليل.</Notice>
  ) : (
    <MenuHealth items={(menuItems ?? []) as HealthItem[]} />
  );
  const visitStats = visits && (
    <>
      <Stat
        label="مرات فتح القائمة · آخر ٣٠ يوم"
        value={num(visits.views_30d)}
        hint={visits.last_visit_at ? `آخر فتح: ${dateTimeAr(visits.last_visit_at)}` : "لم تُفتح القائمة بعد."}
      />
      <Stat
        label="أجهزة مختلفة · آخر ٣٠ يوم"
        value={num(visits.device_days_30d)}
        hint="الجهاز يُحسب مرة في اليوم، فالرقم تقريبي وليس عدد أشخاص."
      />
    </>
  );

  if (displayOnly) {
    return (
      <div className="space-y-6">
        <PageHeader title="الرئيسية" description="منيوك يعرض الأصناف للعملاء بدون طلبات. من هنا تتابع زياراته وجاهزيته." />
        <Hero
          big={menuError ? "—" : num(shownItems.length)}
          bigLabel="صنف ظاهر للعملاء"
          small={menuError ? "—" : num(noPhoto)}
          smallLabel="بدون صورة"
        >
          {editMenu}
          {viewMenu}
        </Hero>
        {visitStats && <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">{visitStats}</section>}
        {visits && visits.views_30d === 0 && (
          <EmptyState
            title="ما فتح أحد القائمة في آخر ٣٠ يوم"
            body="تأكد أن رمز QR مطبوع وموجود على الطاولات أو عند الكاشير."
            action={<Link href="/admin/qr" className={btn("secondary")}>اطبع رمز QR</Link>}
          />
        )}
        {health}
      </div>
    );
  }

  // ---- Ordering tenant ----------------------------------------------------
  // "Today" and the 14 chart days are Riyadh calendar days (UTC+3, no DST);
  // v_revenue_daily buckets by the same day since migration 0093.
  const days = Array.from({ length: 14 }, (_, i) => riyadhDay(new Date(Date.now() - (13 - i) * 86_400_000)));
  const today = days[13];

  const [{ count: ordersToday }, { count: ordersTotal }, { data: dailyRows }, { data: segments }, { data: recent }] =
    await Promise.all([
      sb.from("orders").select("id", { count: "exact", head: true })
        .eq("restaurant_id", rid).neq("status", "cancelled")
        .gte("created_at", riyadhMidnightISO(today)),
      sb.from("orders").select("id", { count: "exact", head: true })
        .eq("restaurant_id", rid).neq("status", "cancelled"),
      sb.from("v_revenue_daily")
        .select("day, orders, revenue")
        .eq("restaurant_id", rid)
        .gte("day", days[0])
        .order("day", { ascending: true }),
      sb.from("v_customer_rfm").select("segment").eq("restaurant_id", rid),
      sb.from("orders")
        .select("id, order_type, total, status, created_at, customers(name, phone)")
        .eq("restaurant_id", rid)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  const byDay = new Map((dailyRows ?? []).map((r: any) => [String(r.day), r]));
  const series = days.map((day) => {
    const row: any = byDay.get(day);
    return { day, orders: row ? Number(row.orders) : 0, revenue: row ? Number(row.revenue) : 0 };
  });

  const segmentCounts = (segments ?? []).reduce<Record<string, number>>((acc, r: any) => {
    const key = r.segment ?? "Prospect";
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader title="الرئيسية" description="طلبات اليوم وإيرادها، وآخر ما وصلك من طلبات." />
      <Hero big={num(ordersToday)} bigLabel="طلب اليوم" small={sar(series[13].revenue)} smallLabel="إيراد اليوم">
        <Link href="/admin/orders" className={ON_RED}>
          <ReceiptIcon size={20} aria-hidden />
          الطلبات
        </Link>
        <Link href="/admin/menu" className={ON_RED_OUTLINE}>
          <NotePencilIcon size={20} aria-hidden />
          عدّل المنيو
        </Link>
      </Hero>

      <section className="grid grid-cols-2 gap-3">
        <Stat label="كل الطلبات" value={num(ordersTotal)} />
        {visits ? (
          <Stat label="فتح القائمة · ٣٠ يوم" value={num(visits.views_30d)} />
        ) : (
          <Stat label="عملاء مميزون" value={num(segmentCounts["Champion"])} />
        )}
      </section>

      <DashboardChart data={series} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card
          title="آخر الطلبات"
          action={<Link href="/admin/orders" className="text-sm font-semibold text-primary hover:underline">كل الطلبات</Link>}
        >
          {!recent || recent.length === 0 ? (
            <EmptyState title="لا توجد طلبات بعد" body="أول ما يطلب عميل من القائمة يظهر طلبه هنا." />
          ) : (
            <ul className="-my-3 divide-y divide-outline-variant">
              {recent.map((o: any) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{o.customers?.name ?? "عميل"}</div>
                    <div className="text-xs text-on-surface-variant">
                      {orderTypeAr(o.order_type)} · {dateTimeAr(o.created_at)}
                    </div>
                  </div>
                  <div className="shrink-0 text-end">
                    <div className="font-semibold tabular-nums">{sar(o.total)}</div>
                    {o.status === "cancelled" && <div className="text-xs text-error">ملغي</div>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card
            title="شرائح العملاء"
            action={<Link href="/admin/customers" className="text-sm font-semibold text-primary hover:underline">العملاء</Link>}
          >
            <ul className="-my-2 divide-y divide-outline-variant text-sm">
              {["Champion", "Loyal", "New", "At-Risk", "Lost", "Prospect"].map((s) => (
                <li key={s} className="flex items-center justify-between py-2">
                  <span>{SEGMENT_AR[s]}</span>
                  <span className="font-semibold tabular-nums">{num(segmentCounts[s])}</span>
                </li>
              ))}
            </ul>
          </Card>
          {health}
        </div>
      </div>
    </div>
  );
}

function MenuHealth({ items }: { items: HealthItem[] }) {
  const shown = items.filter((i) => i.is_active);
  const hidden = items.length - shown.length;
  const checks = [
    { label: "أصناف ظاهرة بدون صورة", list: shown.filter((i) => !i.image_url) },
    { label: "أصناف ظاهرة بدون سعر", list: shown.filter((i) => !i.menu_item_variants?.some((v) => Number(v.price) > 0)) },
  ].filter((c) => c.list.length > 0);

  const editLink = (
    <Link href="/admin/menu" className="text-sm font-semibold text-primary hover:underline">
      افتح المحرر
    </Link>
  );

  if (items.length === 0) {
    return (
      <EmptyState
        title="القائمة فاضية"
        body="أضف أول قسم وأول صنف، وتظهر للعملاء فوراً."
        action={<Link href="/admin/menu" className={btn("primary")}>ابدأ القائمة</Link>}
      />
    );
  }

  return (
    <Card title="جاهزية القائمة" action={editLink}>
      <p className="text-sm text-on-surface-variant">
        {num(shown.length)} صنف ظاهر للعملاء{hidden > 0 && ` · ${num(hidden)} مخفي`}
      </p>
      {checks.length === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-sm font-semibold">
          <CheckCircleIcon size={20} className="shrink-0 text-success" aria-hidden />
          كل الأصناف الظاهرة لها صورة وسعر.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-outline-variant">
          {checks.map((c) => (
            <li key={c.label} className="py-3">
              <div className="flex items-center justify-between gap-3 text-sm font-semibold">
                <span>{c.label}</span>
                <span className="tabular-nums">{num(c.list.length)}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-on-surface-variant">
                {c.list.slice(0, 4).map((i) => i.name_ar).join("، ")}
                {c.list.length > 4 && " وغيرها"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function orderTypeAr(t: string) {
  return t === "delivery" ? "توصيل" : t === "pickup" ? "استلام" : t === "dine_in" ? "في المطعم" : t;
}
