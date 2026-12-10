"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase-browser";
import { ChartBarIcon } from "@phosphor-icons/react/dist/ssr/ChartBar";
import { TrayArrowUpIcon } from "@phosphor-icons/react/dist/ssr/TrayArrowUp";
import { ClipboardTextIcon } from "@phosphor-icons/react/dist/ssr/ClipboardText";
import { GearIcon } from "@phosphor-icons/react/dist/ssr/Gear";
import { LinkSimpleIcon } from "@phosphor-icons/react/dist/ssr/LinkSimple";
import { ArrowClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ArrowClockwise";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { WarningIcon } from "@phosphor-icons/react/dist/ssr/Warning";
import { LightbulbIcon } from "@phosphor-icons/react/dist/ssr/Lightbulb";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";

type OutboxRow = {
  id: string;
  restaurant_id: string;
  order_id: string;
  payload: Record<string, unknown> | null;
  status: string;
  claimed_by: string | null;
  claimed_at: string | null;
  pos_invoice_id: string | null;
  pos_invoice_no: number | null;
  attempts: number;
  last_error: string | null;
  last_attempted_at: string | null;
  synced_at: string | null;
  branch_id: string | null;
  operation_type: string | null;
  created_at: string;
};

type SyncEventRow = {
  id: string;
  order_id: string | null;
  provider: string;
  operation_type: string;
  status: string;
  error_message: string | null;
  duration_ms: number | null;
  external_invoice_id: string | null;
  created_at: string;
};

type PosSettingsRow = {
  restaurant_id: string;
  pos_kind: string;
  pos_branch_id: number | null;
  online_customer_id: number | null;
  counter_id: number | null;
  invoice_type: number | null;
  default_user_id: number | null;
  tax_percent: string;
  is_tax_inclusive: boolean;
  enabled: boolean;
  branch_id: string | null;
  notes: string | null;
};

type ItemMapRow = {
  restaurant_id: string;
  menu_item_id: string;
  pos_item_id: number;
  pos_variant_key: string | null;
  pos_item_name: string | null;
  display_name_override: string | null;
  notes: string | null;
};

type PosCatalogRow = {
  pos_item_id: number;
  pos_item_name: string | null;
  pos_category: string | null;
  price: number | null;
  is_active: boolean;
};

type Props = {
  restaurantId: string;
  outbox: OutboxRow[];
  syncEvents: SyncEventRow[];
  posSettings: PosSettingsRow | null;
  itemMap: ItemMapRow[];
  menuItems: { id: string; name_ar: string; is_active: boolean }[];
  branches: { id: string; name_ar: string }[];
  posCatalog: PosCatalogRow[];
  heldInvoiceCount: number;
};

const TABS = [
  { key: "overview", label: "نظرة عامة", icon: ChartBarIcon },
  { key: "outbox", label: "صندوق الصادر", icon: TrayArrowUpIcon },
  { key: "events", label: "سجل المزامنة", icon: ClipboardTextIcon },
  { key: "settings", label: "إعدادات POS", icon: GearIcon },
  { key: "mapping", label: "ربط الأصناف", icon: LinkSimpleIcon },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const STATUS_PILL: Record<string, { bg: string; text: string; label: string }> = {
  pending: { bg: "bg-warn-container border-warn-line", text: "text-warn", label: "معلّق" },
  claimed: { bg: "bg-info-container border-info-line", text: "text-info", label: "قيد المعالجة" },
  synced: { bg: "bg-success-container border-success-line", text: "text-success", label: "تمت المزامنة" },
  failed: { bg: "bg-error-container border-error-line", text: "text-error", label: "فشل" },
  skipped: { bg: "bg-surface-container border-outline-variant", text: "text-on-surface-variant", label: "تم تخطيه" },
  success: { bg: "bg-success-container border-success-line", text: "text-success", label: "نجاح" },
  timeout: { bg: "bg-warn-container border-warn-line", text: "text-warn", label: "انتهى الوقت" },
};

const OP_TYPE_LABEL: Record<string, string> = {
  create_delivery_invoice: "إنشاء فاتورة توصيل",
  update_delivery_status: "تحديث حالة التوصيل",
  assign_driver: "تعيين سائق",
  settle_driver_cash: "تسوية كاش السائق",
  cancel_delivery_invoice: "إلغاء فاتورة توصيل",
  open_table: "فتح طاولة",
  add_table_items: "إضافة أصناف للطاولة",
  close_table_sync: "إغلاق طاولة",
  generic: "عام",
};

const POS_KIND_LABEL: Record<string, string> = {
  rzrz: "RzRz",
  foodics: "Foodics",
  marn: "Marn",
  loyverse: "Loyverse",
  other: "أخرى",
  none: "بدون",
};

function redactPhone(phone: string | undefined | null): string {
  if (!phone) return "—";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return "***";
  return digits.slice(0, 3) + "***" + digits.slice(-2);
}

function redactPayload(payload: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!payload) return null;
  const safe = { ...payload };
  if (typeof safe.phone === "string") safe.phone = redactPhone(safe.phone);
  if (typeof safe.address === "string") safe.address = "***";
  if (typeof safe.name === "string") safe.name = "***";
  return safe;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "الآن";
  if (mins < 60) return `منذ ${mins} دقيقة`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  return `منذ ${Math.floor(hours / 24)} يوم`;
}

function StatusPill({ status }: { status: string }) {
  const s = STATUS_PILL[status] ?? STATUS_PILL.pending;
  return (
    <span className={`inline-block text-[10px] font-semibold border rounded-full px-2 py-0.5 ${s.bg} ${s.text}`}>
      {s.label}
    </span>
  );
}

export default function PosDashboard({
  restaurantId,
  outbox: initialOutbox,
  syncEvents: initialSyncEvents,
  posSettings,
  itemMap,
  menuItems,
  branches,
  posCatalog,
  heldInvoiceCount,
}: Props) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [outbox, setOutbox] = useState<OutboxRow[]>(initialOutbox);
  const [syncEvents, setSyncEvents] = useState<SyncEventRow[]>(initialSyncEvents);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [bridge, setBridge] = useState<{
    online: boolean;
    last_seen: string | null;
    version: string | null;
    machine_name: string | null;
    uptime_seconds: number | null;
    pending_count: number | null;
  } | null>(null);

  useEffect(() => {
    fetch(`/api/bridge/heartbeat?restaurant_id=${restaurantId}`)
      .then((r) => r.json())
      .then((d) => setBridge(d))
      .catch(() => {});
    const interval = setInterval(() => {
      fetch(`/api/bridge/heartbeat?restaurant_id=${restaurantId}`)
        .then((r) => r.json())
        .then((d) => setBridge(d))
        .catch(() => {});
    }, 60000);
    return () => clearInterval(interval);
  }, [restaurantId]);
  const [localItemMap] = useState<ItemMapRow[]>(itemMap);
  const [branchFilter, setBranchFilter] = useState("all");

  // Realtime subscription on pos_outbox
  useEffect(() => {
    const sb = createClient();
    const channel = sb
      .channel(`pos_outbox:${restaurantId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "pos_outbox", filter: `restaurant_id=eq.${restaurantId}` },
        (payload) => {
          setOutbox((prev) => [payload.new as OutboxRow, ...prev].slice(0, 200));
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "pos_outbox", filter: `restaurant_id=eq.${restaurantId}` },
        (payload) => {
          setOutbox((prev) => prev.map((r) => (r.id === (payload.new as OutboxRow).id ? { ...r, ...(payload.new as OutboxRow) } : r)));
        }
      )
      .subscribe();
    return () => { sb.removeChannel(channel); };
  }, [restaurantId]);

  // Overview stats
  const stats = useMemo(() => {
    const synced = outbox.filter((r) => r.status === "synced").length;
    const failed = outbox.filter((r) => r.status === "failed").length;
    const pending = outbox.filter((r) => r.status === "pending").length;
    const claimed = outbox.filter((r) => r.status === "claimed").length;
    const total = synced + failed;
    const successRate = total > 0 ? (synced / total) * 100 : 0;

    const durations = syncEvents.filter((e) => e.duration_ms).map((e) => e.duration_ms!);
    const avgDuration = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

    const timestamps = [
      ...outbox.filter((r) => r.claimed_at).map((r) => new Date(r.claimed_at!).getTime()),
      ...outbox.filter((r) => r.synced_at).map((r) => new Date(r.synced_at!).getTime()),
    ];
    const lastActivity = timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;
    const oldestPending = outbox
      .filter((r) => r.status === "pending")
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())[0];

    let health: "active" | "idle" | "stale" = "idle";
    if (pending === 0 && lastActivity) health = "idle";
    if (lastActivity && Date.now() - new Date(lastActivity).getTime() < 5 * 60 * 1000) health = "active";
    if (oldestPending && Date.now() - new Date(oldestPending.created_at).getTime() > 5 * 60 * 1000 && (!lastActivity || Date.now() - new Date(lastActivity).getTime() > 5 * 60 * 1000)) health = "stale";
    if (outbox.length === 0) health = "idle";

    const recentFailures = outbox.filter((r) => r.status === "failed").slice(0, 5);

    return { synced, failed, pending, claimed, successRate, avgDuration, lastActivity, health, recentFailures };
  }, [outbox, syncEvents]);

  const filteredOutbox = useMemo(() => {
    let filtered = outbox;
    if (statusFilter !== "all") filtered = filtered.filter((r) => r.status === statusFilter);
    if (branchFilter !== "all") filtered = filtered.filter((r) => r.branch_id === branchFilter);
    return filtered;
  }, [outbox, statusFilter, branchFilter]);

  const mappedIds = new Set(localItemMap.map((m) => m.menu_item_id));
  const unmapped = menuItems.filter((mi) => !mappedIds.has(mi.id));

  async function refreshSyncEvents() {
    const sb = createClient();
    const { data } = await sb
      .from("pos_sync_events")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (data) setSyncEvents(data as SyncEventRow[]);
  }

  const healthConfig = {
    active: { bg: "bg-success-container border-success-line", text: "text-success", dot: "bg-success", label: "نشط" },
    idle: { bg: "bg-surface-low border-outline-variant", text: "text-on-surface-variant", dot: "bg-outline", label: "خامل" },
    stale: { bg: "bg-error-container border-error-line", text: "text-error", dot: "bg-error", label: "متأخر — قد يكون Bridge غير متصل" },
  };

  return (
    <div className="space-y-4">
      {/* Tab bar */}
      <div className="flex gap-1 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={
              "shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold transition-colors " +
              (tab === t.key
                ? "bg-primary-container text-white"
                : "bg-surface-container text-on-surface-variant hover:bg-surface-high")
            }
          >
            <t.icon size={14} aria-hidden /> {t.label}
          </button>
        ))}
      </div>

      {/* ═══════════════ OVERVIEW ═══════════════ */}
      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <KpiCard label="تمت المزامنة" value={String(stats.synced)} color="green" />
            <KpiCard label="فشل" value={String(stats.failed)} color="rose" />
            <KpiCard label="معلّق" value={String(stats.pending)} color="amber" />
            <KpiCard label="قيد المعالجة" value={String(stats.claimed)} color="blue" />
            <KpiCard label="معلّقة في POS" value={String(heldInvoiceCount)} color={heldInvoiceCount > 0 ? "amber" : "green"} />
            <KpiCard label="نسبة النجاح" value={stats.synced + stats.failed > 0 ? `${stats.successRate.toFixed(0)}%` : "—"} color="emerald" />
          </div>

          {/* Sync activity banner */}
          <div className={`border rounded-2xl p-4 flex items-center gap-3 ${healthConfig[stats.health].bg}`}>
            <span className={`size-3 shrink-0 rounded-full ${healthConfig[stats.health].dot}`} aria-hidden />
            <div className="flex-1">
              <div className={`text-sm font-bold ${healthConfig[stats.health].text}`}>
                آخر نشاط مزامنة: {healthConfig[stats.health].label}
              </div>
              {stats.lastActivity && (
                <div className="text-xs text-on-surface-variant mt-0.5">
                  {timeAgo(stats.lastActivity)} — {new Date(stats.lastActivity).toLocaleString("ar-SA", { timeZone: "Asia/Riyadh" })}
                </div>
              )}
              {!stats.lastActivity && outbox.length === 0 && (
                <div className="text-xs text-on-surface-variant mt-0.5">لا توجد طلبات في صندوق الصادر بعد</div>
              )}
            </div>
          </div>

          {/* Bridge App status */}
          {bridge && (
            <div className={`border rounded-2xl p-4 flex items-center gap-3 ${
              bridge.online
                ? "bg-success-container border-success-line"
                : bridge.last_seen
                ? "bg-error-container border-error-line"
                : "bg-surface-low border-outline-variant"
            }`}>
              <span
                className={`size-3 shrink-0 rounded-full ${bridge.online ? "bg-success" : bridge.last_seen ? "bg-error" : "bg-outline"}`}
                aria-hidden
              />
              <div className="flex-1">
                <div className={`text-sm font-bold ${
                  bridge.online ? "text-success" : bridge.last_seen ? "text-error" : "text-on-surface-variant"
                }`}>
                  Bridge App: {bridge.online ? "متصل" : bridge.last_seen ? "غير متصل" : "لم يتصل بعد"}
                </div>
                <div className="flex flex-wrap gap-3 mt-1 text-[10px] text-on-surface-variant">
                  {bridge.version && <span>الإصدار: {bridge.version}</span>}
                  {bridge.machine_name && <span>الجهاز: {bridge.machine_name}</span>}
                  {bridge.uptime_seconds != null && (
                    <span>وقت التشغيل: {Math.floor(bridge.uptime_seconds / 3600)}س {Math.floor((bridge.uptime_seconds % 3600) / 60)}د</span>
                  )}
                  {bridge.last_seen && (
                    <span>آخر اتصال: {timeAgo(bridge.last_seen)}</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Recent failures */}
          {stats.recentFailures.length > 0 && (
            <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-4">
              <h3 className="text-sm font-bold mb-3 text-error">آخر الأخطاء</h3>
              <div className="space-y-2">
                {stats.recentFailures.map((r) => (
                  <div key={r.id} className="flex items-start gap-2 text-xs bg-error-container border border-error-line rounded-lg p-2">
                    <span className="font-mono text-outline shrink-0" dir="ltr">#{r.order_id.slice(0, 8)}</span>
                    <span className="text-error flex-1 truncate">{r.last_error || "خطأ غير محدد"}</span>
                    <span className="text-outline shrink-0">{timeAgo(r.created_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════ OUTBOX ═══════════════ */}
      {tab === "outbox" && (
        <div className="space-y-3">
          <div className="flex gap-2 flex-wrap">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-2 rounded-lg border border-outline-variant text-xs outline-none focus:border-primary"
            >
              <option value="all">كل الحالات</option>
              <option value="pending">معلّق</option>
              <option value="claimed">قيد المعالجة</option>
              <option value="synced">تمت المزامنة</option>
              <option value="failed">فشل</option>
              <option value="skipped">تم تخطيه</option>
            </select>
            {branches.length > 1 && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="h-9 px-2 rounded-lg border border-outline-variant text-xs outline-none focus:border-primary"
              >
                <option value="all">كل الفروع</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name_ar}</option>
                ))}
              </select>
            )}
            <span className="text-xs text-on-surface-variant self-center">{filteredOutbox.length} سجل</span>
          </div>

          {filteredOutbox.length === 0 ? (
            <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-6 text-center">
              <p className="text-sm text-on-surface-variant">لا توجد سجلات في صندوق الصادر.</p>
            </div>
          ) : (
            <div className="bg-surface-lowest border border-outline-variant rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-surface-low text-outline border-b border-outline-variant">
                      <th className="text-right py-2 px-3 font-medium">الطلب</th>
                      <th className="text-center py-2 px-2 font-medium">الحالة</th>
                      <th className="text-center py-2 px-2 font-medium">فاتورة POS</th>
                      <th className="text-center py-2 px-2 font-medium">المحاولات</th>
                      <th className="text-right py-2 px-3 font-medium">آخر خطأ</th>
                      <th className="text-right py-2 px-3 font-medium">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOutbox.map((r) => (
                      <>
                        <tr
                          key={r.id}
                          onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}
                          className="border-b border-outline-variant hover:bg-surface-low cursor-pointer"
                        >
                          <td className="py-2 px-3 font-mono" dir="ltr">#{r.order_id.slice(0, 8)}</td>
                          <td className="py-2 px-2 text-center"><StatusPill status={r.status} /></td>
                          <td className="py-2 px-2 text-center font-mono" dir="ltr">{r.pos_invoice_no ?? "—"}</td>
                          <td className="py-2 px-2 text-center">{r.attempts}</td>
                          <td className="py-2 px-3 text-right text-on-surface-variant max-w-[200px] truncate" title={r.last_error ?? ""}>
                            {r.last_error ? r.last_error.slice(0, 60) : "—"}
                          </td>
                          <td className="py-2 px-3 text-right text-outline">{timeAgo(r.created_at)}</td>
                        </tr>
                        {expandedId === r.id && (
                          <tr key={`${r.id}-detail`}>
                            <td colSpan={6} className="bg-surface-low px-4 py-3">
                              <div className="space-y-2 text-xs">
                                <div className="grid grid-cols-2 gap-2">
                                  <div><span className="text-outline">Order ID:</span> <span className="font-mono" dir="ltr">{r.order_id}</span></div>
                                  <div><span className="text-outline">Bridge:</span> {r.claimed_by || "—"}</div>
                                  <div><span className="text-outline">Claimed:</span> {r.claimed_at ? new Date(r.claimed_at).toLocaleString("ar-SA", { timeZone: "Asia/Riyadh" }) : "—"}</div>
                                  <div><span className="text-outline">Synced:</span> {r.synced_at ? new Date(r.synced_at).toLocaleString("ar-SA", { timeZone: "Asia/Riyadh" }) : "—"}</div>
                                  <div><span className="text-outline">POS Invoice ID:</span> <span className="font-mono" dir="ltr">{r.pos_invoice_id || "—"}</span></div>
                                  <div><span className="text-outline">Operation:</span> {OP_TYPE_LABEL[r.operation_type ?? ""] ?? r.operation_type ?? "—"}</div>
                                </div>
                                {r.last_error && (
                                  <div className="bg-error-container border border-error-line rounded-lg p-2 text-error">{r.last_error}</div>
                                )}
                                {r.payload && (
                                  <details>
                                    <summary className="cursor-pointer text-outline hover:text-on-surface-variant">عرض البيانات (مخفية البيانات الشخصية)</summary>
                                    <pre className="mt-1 bg-surface-lowest border border-outline-variant rounded-lg p-2 overflow-x-auto text-[10px] max-h-48" dir="ltr">
                                      {JSON.stringify(redactPayload(r.payload), null, 2)}
                                    </pre>
                                  </details>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════ SYNC EVENTS ═══════════════ */}
      {tab === "events" && (
        <div className="space-y-3">
          <button
            onClick={refreshSyncEvents}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-surface-container text-xs font-semibold hover:bg-surface-high"
          >
            <ArrowClockwiseIcon size={14} aria-hidden /> تحديث
          </button>

          {syncEvents.length === 0 ? (
            <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-6 text-center">
              <p className="text-sm text-on-surface-variant">لا توجد سجلات مزامنة بعد.</p>
            </div>
          ) : (
            <div className="bg-surface-lowest border border-outline-variant rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-surface-low text-outline border-b border-outline-variant">
                      <th className="text-right py-2 px-3 font-medium">الطلب</th>
                      <th className="text-center py-2 px-2 font-medium">المزود</th>
                      <th className="text-right py-2 px-2 font-medium">العملية</th>
                      <th className="text-center py-2 px-2 font-medium">الحالة</th>
                      <th className="text-center py-2 px-2 font-medium">المدة</th>
                      <th className="text-right py-2 px-3 font-medium">الخطأ</th>
                      <th className="text-right py-2 px-3 font-medium">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {syncEvents.map((e) => (
                      <tr key={e.id} className="border-b border-outline-variant">
                        <td className="py-2 px-3 font-mono" dir="ltr">{e.order_id ? `#${e.order_id.slice(0, 8)}` : "—"}</td>
                        <td className="py-2 px-2 text-center">
                          <span className="text-[10px] bg-info-container text-info border border-info-line rounded-full px-2 py-0.5">
                            {POS_KIND_LABEL[e.provider] ?? e.provider}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right">{OP_TYPE_LABEL[e.operation_type] ?? e.operation_type}</td>
                        <td className="py-2 px-2 text-center"><StatusPill status={e.status} /></td>
                        <td className="py-2 px-2 text-center font-mono" dir="ltr">{e.duration_ms != null ? `${e.duration_ms}ms` : "—"}</td>
                        <td className="py-2 px-3 text-right text-on-surface-variant max-w-[200px] truncate" title={e.error_message ?? ""}>
                          {e.error_message ?? "—"}
                        </td>
                        <td className="py-2 px-3 text-right text-outline">{timeAgo(e.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════ SETTINGS ═══════════════ */}
      {tab === "settings" && (
        <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-5">
          {!posSettings ? (
            <div className="text-center py-8">
              <p className="text-sm text-on-surface-variant">لم يتم تهيئة إعدادات نقاط البيع بعد.</p>
              <p className="text-xs text-outline mt-1">تواصل مع فريق الدعم لتهيئة الربط.</p>
            </div>
          ) : (
            <dl className="space-y-3">
              <SettingsRow label="نوع POS" value={POS_KIND_LABEL[posSettings.pos_kind] ?? posSettings.pos_kind} />
              <SettingsRow
                label="الحالة"
                value={posSettings.enabled ? "مفعّل" : "معطّل"}
              />
              <SettingsRow label="POS Branch ID" value={posSettings.pos_branch_id?.toString() ?? "—"} mono />
              <SettingsRow label="Online Customer ID" value={posSettings.online_customer_id?.toString() ?? "—"} mono />
              <SettingsRow label="Counter ID" value={posSettings.counter_id?.toString() ?? "—"} mono />
              <SettingsRow label="Invoice Type" value={posSettings.invoice_type?.toString() ?? "—"} mono />
              <SettingsRow label="الضريبة" value={`${posSettings.tax_percent}% ${posSettings.is_tax_inclusive ? "(شامل)" : "(غير شامل)"}`} />
              <SettingsRow label="Default User ID" value={posSettings.default_user_id?.toString() ?? "—"} mono />
              {posSettings.notes && <SettingsRow label="ملاحظات" value={posSettings.notes} />}
            </dl>
          )}
        </div>
      )}

      {/* ═══════════════ ITEM MAPPING ═══════════════ */}
      {tab === "mapping" && (
        <MappingTab
          itemMap={localItemMap}
          menuItems={menuItems}
          posCatalog={posCatalog}
          unmapped={unmapped}
          restaurantId={restaurantId}
        />
      )}
    </div>
  );
}

function normalizeAr(s: string): string {
  return s
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

type Suggestion = {
  menuItemId: string;
  menuName: string;
  posItemId: number;
  posName: string;
  posCategory: string | null;
  posPrice: number | null;
  confidence: "high" | "medium" | "low";
};

function findSuggestions(
  unmapped: { id: string; name_ar: string }[],
  catalog: PosCatalogRow[],
  mappedPosIds: Set<number>,
): Suggestion[] {
  const available = catalog.filter((c) => !mappedPosIds.has(c.pos_item_id) && c.is_active && c.pos_item_name);
  const suggestions: Suggestion[] = [];

  for (const mi of unmapped) {
    const norm = normalizeAr(mi.name_ar);
    const words = norm.split(" ").filter((w) => w.length > 1);
    let best: { cat: PosCatalogRow; conf: "high" | "medium" | "low" } | null = null;

    for (const cat of available) {
      const posNorm = normalizeAr(cat.pos_item_name!);
      if (norm === posNorm) {
        best = { cat, conf: "high" };
        break;
      }
      if (posNorm.includes(norm) || norm.includes(posNorm)) {
        if (!best || best.conf !== "high") best = { cat, conf: "medium" };
        continue;
      }
      const posWords = posNorm.split(" ").filter((w) => w.length > 1);
      const overlap = words.filter((w) => posWords.some((pw) => pw.includes(w) || w.includes(pw))).length;
      if (words.length > 0 && overlap / words.length >= 0.5) {
        if (!best) best = { cat, conf: "low" };
      }
    }

    if (best) {
      suggestions.push({
        menuItemId: mi.id,
        menuName: mi.name_ar,
        posItemId: best.cat.pos_item_id,
        posName: best.cat.pos_item_name!,
        posCategory: best.cat.pos_category,
        posPrice: best.cat.price,
        confidence: best.conf,
      });
    }
  }

  return suggestions.sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return order[a.confidence] - order[b.confidence];
  });
}

function MappingTab({
  itemMap: initialItemMap,
  menuItems,
  posCatalog,
  unmapped: initialUnmapped,
  restaurantId,
}: {
  itemMap: ItemMapRow[];
  menuItems: { id: string; name_ar: string; is_active: boolean }[];
  posCatalog: PosCatalogRow[];
  unmapped: { id: string; name_ar: string }[];
  restaurantId: string;
}) {
  const [localItemMap, setLocalItemMap] = useState(initialItemMap);
  const [localUnmapped, setLocalUnmapped] = useState(initialUnmapped);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [mapError, setMapError] = useState<string | null>(null);
  const [manualInputs, setManualInputs] = useState<Record<string, string>>({});
  const [manualSaving, setManualSaving] = useState<string | null>(null);

  const mappedPosIds = useMemo(() => new Set(localItemMap.map((m) => m.pos_item_id)), [localItemMap]);
  const catalogMap = new Map(posCatalog.map((c) => [c.pos_item_id, c]));
  const orphanPosItems = posCatalog.filter((c) => !mappedPosIds.has(c.pos_item_id) && c.is_active);
  const suggestions = useMemo(
    () => findSuggestions(localUnmapped, posCatalog, mappedPosIds).filter((s) => !dismissed.has(s.menuItemId)),
    [localUnmapped, posCatalog, mappedPosIds, dismissed],
  );

  async function confirmMapping(s: Suggestion) {
    setConfirming(s.menuItemId);
    setMapError(null);
    const sb = createClient();
    const { error } = await sb.from("pos_item_map").upsert({
      restaurant_id: restaurantId,
      menu_item_id: s.menuItemId,
      pos_item_id: s.posItemId,
      pos_variant_key: "single",
      pos_item_name: s.posName,
      notes: `auto-matched (${s.confidence})`,
    }, { onConflict: "restaurant_id,menu_item_id,pos_variant_key" });
    if (error) {
      setMapError(`فشل ربط "${s.menuName}": ${error.message}`);
      setConfirming(null);
      return;
    }
    setLocalItemMap((prev) => [...prev, {
      restaurant_id: restaurantId,
      menu_item_id: s.menuItemId,
      pos_item_id: s.posItemId,
      pos_variant_key: "single",
      pos_item_name: s.posName,
      display_name_override: null,
      notes: `auto-matched (${s.confidence})`,
    }]);
    setLocalUnmapped((prev) => prev.filter((u) => u.id !== s.menuItemId));
    setConfirmed((prev) => new Set([...prev, s.menuItemId]));
    setConfirming(null);
  }

  async function manualMap(menuItemId: string, menuName: string) {
    const raw = manualInputs[menuItemId]?.trim();
    if (!raw) { setMapError("أدخل رقم POS Item ID"); return; }
    const posItemId = parseInt(raw, 10);
    if (isNaN(posItemId) || posItemId <= 0) { setMapError("رقم POS Item ID يجب أن يكون رقم صحيح موجب"); return; }

    setManualSaving(menuItemId);
    setMapError(null);
    const cat = posCatalog.find((c) => c.pos_item_id === posItemId);
    const sb = createClient();
    const { error } = await sb.from("pos_item_map").upsert({
      restaurant_id: restaurantId,
      menu_item_id: menuItemId,
      pos_item_id: posItemId,
      pos_variant_key: "single",
      pos_item_name: cat?.pos_item_name ?? null,
      notes: "manual entry",
    }, { onConflict: "restaurant_id,menu_item_id,pos_variant_key" });

    if (error) {
      setMapError(`فشل ربط "${menuName}": ${error.message}`);
      setManualSaving(null);
      return;
    }
    setLocalItemMap((prev) => [...prev, {
      restaurant_id: restaurantId,
      menu_item_id: menuItemId,
      pos_item_id: posItemId,
      pos_variant_key: "single",
      pos_item_name: cat?.pos_item_name ?? null,
      display_name_override: null,
      notes: "manual entry",
    }]);
    setLocalUnmapped((prev) => prev.filter((u) => u.id !== menuItemId));
    setManualInputs((prev) => { const next = { ...prev }; delete next[menuItemId]; return next; });
    setManualSaving(null);
  }

  return (
    <div className="space-y-4">
      {/* Progress */}
      <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-bold">ربط الأصناف</span>
          <span className="text-xs text-on-surface-variant">
            {localItemMap.length} من {menuItems.length} صنف مربوط
          </span>
        </div>
        <div className="h-3 rounded-full bg-surface-container overflow-hidden">
          <div
            className="h-full rounded-full bg-primary/70"
            style={{ width: `${menuItems.length > 0 ? (localItemMap.length / menuItems.length) * 100 : 0}%` }}
          />
        </div>
        <div className="flex gap-4 mt-2 text-[10px] text-outline">
          <span className="inline-flex items-center gap-1"><CheckCircleIcon size={12} className="text-success" aria-hidden /> مربوط: {localItemMap.length}</span>
          <span className="inline-flex items-center gap-1"><WarningIcon size={12} className="text-warn" aria-hidden /> غير مربوط: {localUnmapped.length}</span>
          {suggestions.length > 0 && <span className="inline-flex items-center gap-1"><LightbulbIcon size={12} className="text-info" aria-hidden /> اقتراحات: {suggestions.length}</span>}
          {orphanPosItems.length > 0 && <span className="inline-flex items-center gap-1"><MagnifyingGlassIcon size={12} className="text-info" aria-hidden /> أصناف POS بدون ربط: {orphanPosItems.length}</span>}
        </div>
      </div>

      {/* Auto-suggest matches */}
      {suggestions.length > 0 && (
        <div className="bg-surface-lowest border-2 border-info-line rounded-2xl p-4">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-sm font-bold text-on-info-container">اقتراحات ربط تلقائي ({suggestions.length})</h3>
            {dismissed.size > 0 && (
              <button
                onClick={() => setDismissed(new Set())}
                className="text-[10px] text-info hover:text-on-info-container underline"
              >
                إظهار المتخطّاة ({dismissed.size})
              </button>
            )}
          </div>
          <p className="text-[10px] text-outline mb-3">
            تطابقات مقترحة بناءً على تشابه الاسم. راجع كل اقتراح واضغط "تأكيد" أو "تخطي".
          </p>
          {mapError && (
            <div className="mb-3 text-xs text-error bg-error-container border border-error-line rounded-lg px-3 py-2">
              {mapError}
            </div>
          )}
          <div className="space-y-2">
            {suggestions.map((s) => {
              const confStyle = {
                high: { bg: "bg-success-container border-success-line", badge: "bg-success-container text-success", label: "تطابق عالي" },
                medium: { bg: "bg-warn-container border-warn-line", badge: "bg-warn-container text-warn", label: "تطابق متوسط" },
                low: { bg: "bg-surface-low border-outline-variant", badge: "bg-surface-container text-on-surface-variant", label: "تطابق ضعيف" },
              }[s.confidence];
              return (
                <div key={s.menuItemId} className={`border rounded-2xl p-3 ${confStyle.bg}`}>
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${confStyle.badge}`}>{confStyle.label}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <div className="text-[10px] text-outline mb-0.5">MenuLink</div>
                          <div className="font-bold text-on-surface">{s.menuName}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-outline mb-0.5">POS (#{s.posItemId})</div>
                          <div className="font-bold text-on-surface">{s.posName}</div>
                          {s.posCategory && <div className="text-[10px] text-outline">{s.posCategory}</div>}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        onClick={() => confirmMapping(s)}
                        disabled={confirming === s.menuItemId}
                        className="inline-flex items-center justify-center gap-1 h-8 px-3 rounded-lg bg-success text-white text-[11px] font-bold hover:bg-success disabled:opacity-50"
                      >
                        {confirming === s.menuItemId ? "..." : <><CheckIcon size={12} weight="bold" aria-hidden /> تأكيد</>}
                      </button>
                      <button
                        onClick={() => setDismissed((prev) => new Set([...prev, s.menuItemId]))}
                        className="h-8 px-3 rounded-lg bg-surface-lowest border border-outline-variant text-on-surface-variant text-[11px] font-bold hover:bg-surface-low"
                      >
                        تخطي
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mapped items */}
      {localItemMap.length > 0 && (
        <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-4">
          <h3 className="text-sm font-bold mb-3">أصناف مربوطة ({localItemMap.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-outline border-b border-outline-variant">
                  <th className="text-right py-2 font-medium">صنف MenuLink</th>
                  <th className="text-right py-2 font-medium">اسم POS</th>
                  <th className="text-center py-2 font-medium w-20">POS ID</th>
                  <th className="text-center py-2 font-medium w-20">Variant</th>
                  <th className="text-center py-2 font-medium w-16">المطابقة</th>
                </tr>
              </thead>
              <tbody>
                {localItemMap.map((m) => {
                  const mi = menuItems.find((i) => i.id === m.menu_item_id);
                  const cat = catalogMap.get(m.pos_item_id);
                  const posName = m.pos_item_name ?? cat?.pos_item_name ?? null;
                  const menuName = mi?.name_ar ?? "";
                  const hasMatch = posName != null;
                  return (
                    <tr key={`${m.menu_item_id}-${m.pos_variant_key}`} className="border-b border-outline-variant last:border-0">
                      <td className="py-2 text-right font-semibold text-on-surface">{menuName || m.menu_item_id.slice(0, 8)}</td>
                      <td className="py-2 text-right text-on-surface-variant">{posName ?? "—"}</td>
                      <td className="py-2 text-center font-mono text-on-surface-variant" dir="ltr">{m.pos_item_id}</td>
                      <td className="py-2 text-center font-mono text-outline" dir="ltr">{m.pos_variant_key ?? "—"}</td>
                      <td className="py-2 text-center">
                        {hasMatch ? (
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-success-container text-success text-[10px] leading-5 text-center"><CheckIcon size={12} weight="bold" aria-hidden /></span>
                        ) : (
                          <span className="inline-block w-5 h-5 rounded-full bg-surface-container text-outline text-[10px] leading-5 text-center">?</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Unmapped MenuLink items — manual entry */}
      {localUnmapped.length > 0 && (
        <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-4">
          <h3 className="text-sm font-bold mb-3 text-warn">أصناف غير مربوطة — ربط يدوي ({localUnmapped.length})</h3>
          {mapError && (
            <div className="mb-3 text-xs text-error bg-error-container border border-error-line rounded-lg px-3 py-2">
              {mapError}
            </div>
          )}
          <div className="space-y-2">
            {localUnmapped.map((mi) => {
              const inputVal = manualInputs[mi.id] ?? "";
              const previewCat = inputVal ? posCatalog.find((c) => c.pos_item_id === parseInt(inputVal, 10)) : null;
              return (
                <div key={mi.id} className="flex items-center gap-2 text-xs py-2 border-b border-outline-variant last:border-0">
                  <span className="text-warn">●</span>
                  <span className="text-on-surface-variant flex-1 min-w-0 truncate font-semibold">{mi.name_ar}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {previewCat && (
                      <span className="text-[10px] text-success max-w-[120px] truncate" title={previewCat.pos_item_name ?? ""}>
                        ← {previewCat.pos_item_name}
                      </span>
                    )}
                    <input
                      type="number"
                      placeholder="POS ID"
                      value={inputVal}
                      onChange={(e) => setManualInputs((prev) => ({ ...prev, [mi.id]: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === "Enter") manualMap(mi.id, mi.name_ar); }}
                      className="w-20 h-8 rounded-lg border border-outline-variant px-2 text-xs font-mono outline-none focus:border-primary"
                      dir="ltr"
                    />
                    <button
                      onClick={() => manualMap(mi.id, mi.name_ar)}
                      disabled={manualSaving === mi.id || !inputVal}
                      className="h-8 px-2.5 rounded-lg bg-primary-container text-white text-[10px] font-bold hover:opacity-90 disabled:opacity-40"
                    >
                      {manualSaving === mi.id ? "..." : "ربط"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[10px] text-outline mt-3">
            أدخل رقم POS Item ID واضغط "ربط". عند إدخال الرقم سيظهر اسم الصنف في POS للتأكد.
          </p>
        </div>
      )}

      {/* Orphan POS items (in POS catalog but not mapped to any MenuLink item) */}
      {orphanPosItems.length > 0 && (
        <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-4">
          <h3 className="text-sm font-bold mb-3 text-info">أصناف POS بدون ربط بـ MenuLink ({orphanPosItems.length})</h3>
          <p className="text-[10px] text-outline mb-3">
            هذه الأصناف موجودة في نظام نقاط البيع لكن ليس لها مقابل في قائمة MenuLink.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-outline border-b border-outline-variant">
                  <th className="text-center py-2 font-medium w-20">POS ID</th>
                  <th className="text-right py-2 font-medium">اسم POS</th>
                  <th className="text-right py-2 font-medium w-20">التصنيف</th>
                  <th className="text-center py-2 font-medium w-20">السعر</th>
                </tr>
              </thead>
              <tbody>
                {orphanPosItems.map((c) => (
                  <tr key={c.pos_item_id} className="border-b border-outline-variant last:border-0">
                    <td className="py-1.5 text-center font-mono" dir="ltr">{c.pos_item_id}</td>
                    <td className="py-1.5 text-right text-on-surface-variant">{c.pos_item_name ?? "—"}</td>
                    <td className="py-1.5 text-right text-outline">{c.pos_category ?? "—"}</td>
                    <td className="py-1.5 text-center font-mono" dir="ltr">{c.price != null ? `${c.price}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {posCatalog.length === 0 && (
        <div className="bg-surface-low border border-outline-variant rounded-2xl p-4 text-center">
          <p className="text-xs text-on-surface-variant">
            لم يتم استيراد قائمة أصناف POS بعد. عند تشغيل Bridge App مع خاصية المزامنة، ستظهر الأصناف هنا تلقائياً.
          </p>
        </div>
      )}

      {localItemMap.length === 0 && localUnmapped.length === 0 && (
        <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-6 text-center">
          <p className="text-sm text-on-surface-variant">لا توجد أصناف في القائمة.</p>
        </div>
      )}
    </div>
  );
}

const COLOR_MAP: Record<string, { bg: string; border: string; text: string }> = {
  green: { bg: "bg-success-container", border: "border-success-line", text: "text-success" },
  rose: { bg: "bg-error-container", border: "border-error-line", text: "text-error" },
  amber: { bg: "bg-warn-container", border: "border-warn-line", text: "text-warn" },
  blue: { bg: "bg-info-container", border: "border-info-line", text: "text-info" },
  emerald: { bg: "bg-success-container", border: "border-success-line", text: "text-success" },
  purple: { bg: "bg-surface-lowest", border: "border-outline-variant", text: "text-on-surface" },
};

function KpiCard({ label, value, color }: { label: string; value: string; color: string }) {
  const c = COLOR_MAP[color] ?? COLOR_MAP.blue;
  return (
    <div className={`${c.bg} border ${c.border} rounded-2xl px-3 py-3 text-center`}>
      <div className={`text-xl font-bold ${c.text}`}>{value}</div>
      <div className="text-[10px] text-on-surface-variant font-semibold mt-0.5">{label}</div>
    </div>
  );
}

function SettingsRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-outline-variant last:border-0">
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className={`text-xs font-semibold text-on-surface ${mono ? "font-mono" : ""}`} dir={mono ? "ltr" : undefined}>{value}</dd>
    </div>
  );
}
