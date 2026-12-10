import Image from "next/image";
import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase-server";
import { getEnabledAddons, type AddonKey } from "@/lib/addons";
import type { Restaurant } from "@/lib/types";
import type { Icon } from "@phosphor-icons/react";
import SubscriptionBanner from "./subscription-banner";
import { LockedNavItem, MobileNav, NavLink } from "./_ui/nav";
import { btn } from "./_ui/kit";
import { HouseIcon } from "@phosphor-icons/react/dist/ssr/House";
import { ReceiptIcon } from "@phosphor-icons/react/dist/ssr/Receipt";
import { ForkKnifeIcon } from "@phosphor-icons/react/dist/ssr/ForkKnife";
import { UsersIcon } from "@phosphor-icons/react/dist/ssr/Users";
import { QrCodeIcon } from "@phosphor-icons/react/dist/ssr/QrCode";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { StorefrontIcon } from "@phosphor-icons/react/dist/ssr/Storefront";
import { MopedIcon } from "@phosphor-icons/react/dist/ssr/Moped";
import { MapPinIcon } from "@phosphor-icons/react/dist/ssr/MapPin";
import { ArmchairIcon } from "@phosphor-icons/react/dist/ssr/Armchair";
import { ChartBarIcon } from "@phosphor-icons/react/dist/ssr/ChartBar";
import { WalletIcon } from "@phosphor-icons/react/dist/ssr/Wallet";
import { TrophyIcon } from "@phosphor-icons/react/dist/ssr/Trophy";
import { ArrowsClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ArrowsClockwise";
import { BellIcon } from "@phosphor-icons/react/dist/ssr/Bell";
import { GearIcon } from "@phosphor-icons/react/dist/ssr/Gear";
import { SignOutIcon } from "@phosphor-icons/react/dist/ssr/SignOut";

type NavItem = {
  href: string;
  label: string;
  Icon: Icon;
  addon: AddonKey | null; // null = base feature, always available
  ownerOnly: boolean;     // page calls requireOwner(): hide it from team admins
  pitch?: string;         // set = shown locked to owners who don't have it
};

const NAV: NavItem[] = [
  { href: "/admin",            label: "الرئيسية",        Icon: HouseIcon,           addon: null,                ownerOnly: false },
  { href: "/admin/orders",     label: "الطلبات",          Icon: ReceiptIcon,         addon: null,                ownerOnly: false, pitch: "العميل يطلب من القائمة مباشرة، والطلب يوصلك هنا لحظة وصوله." },
  { href: "/admin/menu",       label: "القائمة",          Icon: ForkKnifeIcon,       addon: null,                ownerOnly: false },
  { href: "/admin/customers",  label: "العملاء",          Icon: UsersIcon,           addon: null,                ownerOnly: false, pitch: "سجل بعملائك وطلباتهم، مقسّمين حسب نشاطهم: مميزون، دائمون، جدد، وغائبون." },
  { href: "/admin/qr",         label: "رمز QR",           Icon: QrCodeIcon,          addon: null,                ownerOnly: false },
  { href: "/admin/info",       label: "معلومات المطعم",   Icon: GearIcon,            addon: null,                ownerOnly: true },
  { href: "/admin/team",       label: "الفريق",           Icon: UsersThreeIcon,      addon: "branch_admins",     ownerOnly: true, pitch: "أضف موظفين، وحدّد صلاحياتهم، واربطهم بالفروع." },
  { href: "/admin/branches",   label: "الفروع",           Icon: StorefrontIcon,      addon: "multi_branch",      ownerOnly: true, pitch: "أضف فروع مطعمك، ولكل فرع رقم واتساب وعنوان وأنواع خدمة مستقلة." },
  { href: "/admin/drivers",    label: "السائقون",         Icon: MopedIcon,           addon: "drivers",           ownerOnly: true, pitch: "أضف سائقيك وعيّنهم للفروع، واختر السائق لكل طلب توصيل لتتبّع المسؤولية والتسوية." },
  { href: "/admin/zones",      label: "نطاق التوصيل",     Icon: MapPinIcon,          addon: "delivery_zones",    ownerOnly: true, pitch: "حدّد نطاق التوصيل لكل فرع، مع رسوم توصيل وحد أدنى للطلب. الطلبات خارج النطاق تُرفض تلقائياً." },
  { href: "/admin/tables",     label: "الطاولات",         Icon: ArmchairIcon,        addon: "tables_qr",         ownerOnly: true, pitch: "رمز QR لكل طاولة، والطلب يوصلك ومعه رقم الطاولة." },
  { href: "/admin/reports",    label: "التقارير",         Icon: ChartBarIcon,        addon: "advanced_reports",  ownerOnly: true, pitch: "تقارير تشغيلية حسب الفرع ونوع الطلب والسائق والحالة والفترة." },
  { href: "/admin/accounting", label: "حسابات الفروع",    Icon: WalletIcon,          addon: "branch_accounting", ownerOnly: true, pitch: "إيرادات وطلبات كل فرع، ومقارنة أداء الفروع في نظرة واحدة." },
  { href: "/admin/loyalty",    label: "الولاء",           Icon: TrophyIcon,          addon: "loyalty",           ownerOnly: true, pitch: "نقاط لعملائك على كل طلب، مع مستويات ومكافأة ترحيب." },
  { href: "/admin/pos",        label: "نقاط البيع",       Icon: ArrowsClockwiseIcon, addon: "pos_bridge",        ownerOnly: true, pitch: "ربط الطلبات مع نظام نقاط البيع، ومتابعة المزامنة والأخطاء وربط الأصناف." },
  { href: "/admin/broadcast",  label: "الإشعارات",        Icon: BellIcon,            addon: "push_marketing",    ownerOnly: true, pitch: "أرسل إشعارات لجوالات عملائك حسب الشريحة." },
];

// A menu-only tenant takes no orders, so only these pages mean anything to it.
const DISPLAY_ONLY_PATHS = new Set(["/admin", "/admin/menu", "/admin/qr", "/admin/info"]);

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Login page is also under /admin but should NOT be wrapped in the shell.
  const path = headers().get("x-pathname") ?? "";
  if (path.startsWith("/admin/login")) return <>{children}</>;

  // Anyone reaching /admin/* (besides /login) must be an owner or team admin.
  const me = await requireAdmin();

  const sb = createClient();
  const [{ data: restaurant }, enabledAddons] = await Promise.all([
    sb.from("restaurants").select("*").eq("id", me.restaurant_id).single(),
    getEnabledAddons(me.restaurant_id),
  ]);

  const r = restaurant as (Restaurant & { display_only_mode?: boolean }) | null;
  const displayOnly = r?.display_only_mode === true;
  const isOwner = me.role === "restaurant_owner";
  // Owners also see what they don't have, locked: a reason to ask for it.
  type Row = NavItem & { locked: boolean };
  const rows: Row[] = [];
  for (const n of NAV) {
    if (n.ownerOnly && !isOwner) continue;
    const open = displayOnly ? DISPLAY_ONLY_PATHS.has(n.href) : !n.addon || enabledAddons.has(n.addon);
    if (open || (isOwner && n.pitch)) rows.push({ ...n, locked: !open });
  }
  const openFirst = (a: Row, b: Row) => Number(a.locked) - Number(b.locked); // stable: keeps NAV order
  const base = rows.filter((n) => !n.addon).sort(openFirst);
  const addons = rows.filter((n) => n.addon).sort(openFirst);
  const name = r?.name ?? "—";

  const row = ({ href, label, Icon, locked, pitch }: Row) =>
    locked ? (
      <LockedNavItem key={href} label={label} pitch={pitch ?? ""}>
        <Icon size={20} aria-hidden />
      </LockedNavItem>
    ) : (
      <NavLink key={href} href={href}>
        <Icon size={20} aria-hidden />
        {label}
      </NavLink>
    );

  const links = (
    <nav aria-label="أقسام اللوحة" className="space-y-1">
      {base.map(row)}
      {addons.length > 0 && (
        <>
          <div className="px-3 pb-1 pt-4 text-xs font-bold text-brand-muted">الخدمات الإضافية</div>
          {addons.map(row)}
        </>
      )}
    </nav>
  );

  const logout = (
    <form action="/admin/logout" method="post">
      <button className={btn("ghost", "sm")}>
        <SignOutIcon size={18} aria-hidden />
        خروج
      </button>
    </form>
  );

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] overflow-x-clip bg-brand-bg text-brand-ink [&_:focus-visible]:outline [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-brand-primary"
    >
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm"
      >
        تخطَّ إلى المحتوى
      </a>

      <header className="sticky top-0 z-30 border-b border-brand-line bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <MobileNav title={name}>
            {links}
            <div className="mt-4 space-y-3 border-t border-brand-line px-3 pt-4">
              <div className="truncate text-xs text-brand-muted" dir="ltr">{me.email}</div>
              {logout}
            </div>
          </MobileNav>
          <Image src="/menulink-logo.png" alt="MenuLink" width={32} height={32} className="shrink-0 rounded-md" />
          <div className="min-w-0 flex-1 truncate font-display font-bold">{name}</div>
          {displayOnly && (
            <span className="hidden shrink-0 rounded-full bg-neutral-100 px-3 py-1 text-xs font-semibold text-neutral-700 sm:inline">
              قائمة عرض بدون طلبات
            </span>
          )}
          <span className="hidden truncate text-sm text-brand-muted lg:inline" dir="ltr">{me.email}</span>
          <div className="hidden md:block">{logout}</div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 md:grid-cols-[13rem_minmax(0,1fr)]">
        <aside className="hidden md:block">
          {/* Scrolls on short screens; the padding keeps focus rings from being clipped. */}
          <div className="sticky top-20 -m-2 max-h-[calc(100dvh-5.5rem)] overflow-y-auto p-2 pb-4 [scrollbar-color:theme(colors.neutral.300)_transparent] [scrollbar-width:thin]">{links}</div>
        </aside>
        <main id="admin-main" className="min-w-0 space-y-6">
          <SubscriptionBanner restaurantId={me.restaurant_id} />
          {children}
        </main>
      </div>
    </div>
  );
}
