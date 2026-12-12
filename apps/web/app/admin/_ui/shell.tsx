// Server half of the admin shell. Prop-driven (no data fetching) so the
// layout renders it with the signed-in restaurant and a preview page can
// render it with test data.
import Image from "next/image";
import type { ReactNode } from "react";
import type { Icon } from "@phosphor-icons/react";
import type { AddonKey } from "@/lib/addons";
import { AdminNav, LockedNavItem, NavLink, type Dest } from "./nav";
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
import { FilmStripIcon } from "@phosphor-icons/react/dist/ssr/FilmStrip";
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

// Base pages first, in rail / bottom-bar order (the bar shows the first three open ones).
const NAV: NavItem[] = [
  { href: "/admin",            label: "الرئيسية",        Icon: HouseIcon,           addon: null,                ownerOnly: false },
  { href: "/admin/menu",       label: "المنيو",           Icon: ForkKnifeIcon,       addon: null,                ownerOnly: false },
  { href: "/admin/orders",     label: "الطلبات",          Icon: ReceiptIcon,         addon: null,                ownerOnly: false, pitch: "العميل يطلب من القائمة مباشرة، والطلب يوصلك هنا لحظة وصوله." },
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
  { href: "/admin/videos",     label: "فيديوهات المنيو",  Icon: FilmStripIcon,       addon: "video_studio",      ownerOnly: true, pitch: "غيّر فيديو الواجهة ومقاطع المنيو بنفسك من جوالك، وشاهدها قبل النشر." },
];

// Everyday pages in the rail / bottom bar; the rest live in «المزيد».
const EVERYDAY = new Set(["/admin", "/admin/menu", "/admin/orders", "/admin/customers", "/admin/qr"]);

// A menu-only tenant takes no orders, so only these pages mean anything to it.
const DISPLAY_ONLY_PATHS = new Set(["/admin", "/admin/menu", "/admin/qr", "/admin/info", "/admin/videos"]);

type Row = NavItem & { locked: boolean };

export function AdminShell({
  name,
  email,
  displayOnly,
  isOwner,
  videoMenu,
  enabledAddons,
  banner,
  children,
}: {
  name: string;
  email: string;
  displayOnly: boolean;
  isOwner: boolean;
  videoMenu: boolean; // the menu design has a video hero + reel (theme.qm)

  enabledAddons: Set<AddonKey>;
  banner?: ReactNode;
  children: ReactNode;
}) {
  // Owners also see what they don't have, locked: a reason to ask for it.
  const rows: Row[] = [];
  for (const n of NAV) {
    if (n.ownerOnly && !isOwner) continue;
    if (n.addon === "video_studio" && !videoMenu) continue; // nothing to change without a video design
    const allowed = !displayOnly || DISPLAY_ONLY_PATHS.has(n.href);
    const open = allowed && (!n.addon || enabledAddons.has(n.addon));
    if (open || (isOwner && n.pitch)) rows.push({ ...n, locked: !open });
  }
  const everyday = rows.filter((n) => !n.locked && EVERYDAY.has(n.href));
  const settings = rows.filter((n) => !n.locked && !n.addon && !EVERYDAY.has(n.href));
  // Add-ons (open first) and anything locked, base pages included.
  const extras = rows
    .filter((n) => n.addon || n.locked)
    .sort((a, b) => Number(a.locked) - Number(b.locked)); // stable: keeps NAV order

  const dests: Dest[] = everyday.map(({ href, label, Icon }) => ({
    href,
    label,
    icon: <Icon size={24} aria-hidden />,
    iconActive: <Icon size={24} weight="fill" aria-hidden />,
  }));

  const sheetRow = ({ href, label, Icon, locked, pitch }: Row) =>
    locked ? (
      <LockedNavItem key={href} label={label} pitch={pitch ?? ""}>
        <Icon size={22} aria-hidden />
      </LockedNavItem>
    ) : (
      <NavLink key={href} href={href}>
        <Icon size={22} aria-hidden />
        {label}
      </NavLink>
    );

  const heading = "px-4 pb-1 pt-5 text-sm font-bold text-on-surface-variant";
  const more = (
    <>
      {/* Everyday pages the phone bar has no room for. */}
      {everyday.length > 3 && <div className="md:hidden">{everyday.slice(3).map(sheetRow)}</div>}
      {settings.map(sheetRow)}
      {extras.length > 0 && (
        <>
          <div className={heading}>خدمات إضافية</div>
          {extras.map(sheetRow)}
        </>
      )}
      <div className="mt-5 border-t border-outline-variant px-4 pt-4">
        <div className="truncate text-sm text-on-surface-variant" dir="ltr">{email}</div>
        <form action="/admin/logout" method="post" className="mt-2">
          <button className="-ms-4 flex h-12 items-center gap-3 rounded-full px-4 text-sm font-semibold text-on-surface hover:bg-on-surface/[0.08]">
            <SignOutIcon size={22} aria-hidden />
            تسجيل الخروج
          </button>
        </form>
      </div>
    </>
  );

  const logo = (size: number) => (
    <Image src="/menulink-logo.png" alt="MenuLink" width={size} height={size} className="shrink-0 rounded-xl" />
  );

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] overflow-x-clip bg-surface text-on-surface [&_:focus-visible]:outline [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-primary"
    >
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50 focus:rounded-full focus:bg-surface-lowest focus:px-4 focus:py-2 focus:text-sm"
      >
        تخطَّ إلى المحتوى
      </a>

      <div className="md:grid md:grid-cols-[88px_minmax(0,1fr)]">
        <div className="min-w-0 md:col-start-2 md:row-start-1">
          <header className="sticky top-0 z-20 bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
            <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 md:px-8">
              <span className="md:hidden">{logo(32)}</span>
              <div className="min-w-0 flex-1 truncate font-display text-lg font-bold">{name}</div>
              {displayOnly && (
                <span className="shrink-0 rounded-lg bg-surface-container px-3 py-1.5 text-xs font-semibold text-on-surface-variant">
                  قائمة عرض بدون طلبات
                </span>
              )}
            </div>
          </header>
          <main id="admin-main" className="mx-auto min-w-0 max-w-6xl space-y-6 px-4 pb-32 pt-2 md:px-8 md:pb-12">
            {banner}
            {children}
          </main>
        </div>
        <AdminNav dests={dests} more={more} logo={logo(40)} />
      </div>
    </div>
  );
}
