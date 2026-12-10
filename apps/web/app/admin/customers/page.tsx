import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase-server";
import { hasAddon } from "@/lib/addons";
import CustomersTable from "./customers-table";

const SEGMENT_KPI: {
  key: string;
  label: string;
  hint: string;
  color: string;
  bg: string;
  border: string;
}[] = [
  {
    key: "Champion",
    label: "مميزون",
    hint: "الأعلى ولاءً — حافظ عليهم",
    color: "text-on-accent-container",
    bg: "bg-accent-container",
    border: "border-accent-line",
  },
  {
    key: "Loyal",
    label: "دائمون",
    hint: "عملاء دائمون",
    color: "text-on-success-container",
    bg: "bg-success-container",
    border: "border-success-line",
  },
  {
    key: "New",
    label: "جدد",
    hint: "أول طلب لهم",
    color: "text-on-info-container",
    bg: "bg-info-container",
    border: "border-info-line",
  },
  {
    key: "At-Risk",
    label: "مهددون بالغياب",
    hint: "غابوا ٣١-٦٠ يوم — أرسل عرض",
    color: "text-on-warn-container",
    bg: "bg-warn-container",
    border: "border-warn-line",
  },
  {
    key: "Lost",
    label: "غائبون",
    hint: "أكثر من ٦٠ يوم — حملة استرجاع",
    color: "text-on-error-container",
    bg: "bg-error-container",
    border: "border-error-line",
  },
];

export default async function CustomersPage() {
  const me = await requireAdmin();
  const sb = createClient();

  const [{ data: rfm }, { data: ltv }, excelEnabled, pushEnabled] = await Promise.all([
    sb.from("v_customer_rfm").select("*").eq("restaurant_id", me.restaurant_id),
    sb.from("v_customer_ltv").select("customer_id, lifetime_value, avg_order_value, orders_count, first_order_at, last_order_at").eq("restaurant_id", me.restaurant_id),
    hasAddon(me.restaurant_id, "excel_export"),
    hasAddon(me.restaurant_id, "push_marketing"),
  ]);

  const ltvByCust = new Map((ltv ?? []).map((r: any) => [r.customer_id, r]));
  const rows = (rfm ?? []).map((r: any) => {
    const l = ltvByCust.get(r.customer_id) as any;
    return {
      customer_id: r.customer_id as string,
      name: r.name as string | null,
      phone: r.phone as string,
      segment: r.segment as string | null,
      frequency: Number(r.frequency ?? 0),
      monetary: Number(r.monetary ?? 0),
      recency_days: r.recency_days as number | null,
      avg_order_value: l?.avg_order_value != null ? Number(l.avg_order_value) : null,
      lifetime_value: Number(l?.lifetime_value ?? r.monetary ?? 0),
      first_order_at: l?.first_order_at ?? null,
      last_order_at: r.last_order_at ?? null,
    };
  });

  // KPI counts
  const totalCustomers = rows.length;
  const totalRevenue = rows.reduce((s, r) => s + r.monetary, 0);
  const avgPerCustomer = totalCustomers > 0 ? totalRevenue / totalCustomers : 0;
  const segCount: Record<string, number> = {};
  rows.forEach((r) => {
    const k = r.segment ?? "Prospect";
    segCount[k] = (segCount[k] ?? 0) + 1;
  });

  const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">العملاء</h1>
      <p className="text-sm text-on-surface-variant">
        العملاء مرتّبون حسب آخر طلب وعدد الطلبات والمبلغ المصروف. اضغط رقم الجوال للاتصال أو واتساب.
      </p>

      {/* Top-line KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <KpiCard
          label="إجمالي العملاء"
          value={fmt(totalCustomers)}
          tone="bg-surface-lowest text-on-surface"
        />
        <KpiCard
          label="إجمالي الإيرادات"
          value={`${fmt(totalRevenue)} ر.س`}
          tone="bg-surface-lowest text-on-surface"
        />
        <KpiCard
          label="متوسط القيمة لكل عميل"
          value={`${fmt(avgPerCustomer)} ر.س`}
          tone="bg-surface-lowest text-on-surface"
        />
      </div>

      {/* Segment KPI cards with color coding */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {SEGMENT_KPI.map((s) => (
          <div
            key={s.key}
            className={`rounded-2xl border-2 px-3 py-3 ${s.bg} ${s.border}`}
          >
            <div className={`text-2xl font-extrabold ${s.color}`}>
              {fmt(segCount[s.key] ?? 0)}
            </div>
            <div className={`text-sm font-semibold ${s.color}`}>{s.label}</div>
            <div className={`text-[11px] mt-0.5 ${s.color} opacity-75`}>{s.hint}</div>
          </div>
        ))}
      </div>

      <CustomersTable rows={rows} excelEnabled={excelEnabled} pushEnabled={pushEnabled} restaurantId={me.restaurant_id} />
    </div>
  );
}

function KpiCard({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className={`rounded-2xl shadow-sm px-4 py-3 ${tone}`}>
      <div className="text-xs opacity-80">{label}</div>
      <div className="text-2xl font-extrabold mt-1">{value}</div>
    </div>
  );
}
