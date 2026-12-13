import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { WhatsappLogoIcon } from "@phosphor-icons/react/dist/ssr/WhatsappLogo";
import { PhoneIcon } from "@phosphor-icons/react/dist/ssr/Phone";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/dist/ssr/EnvelopeSimple";
import { ArrowUpLeftIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpLeft";
import { FilmStripIcon } from "@phosphor-icons/react/dist/ssr/FilmStrip";
import { StarIcon } from "@phosphor-icons/react/dist/ssr/Star";
import { TrophyIcon } from "@phosphor-icons/react/dist/ssr/Trophy";
import { BellRingingIcon } from "@phosphor-icons/react/dist/ssr/BellRinging";
import { BellIcon } from "@phosphor-icons/react/dist/ssr/Bell";
import { StorefrontIcon } from "@phosphor-icons/react/dist/ssr/Storefront";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { MopedIcon } from "@phosphor-icons/react/dist/ssr/Moped";
import { PolygonIcon } from "@phosphor-icons/react/dist/ssr/Polygon";
import { ChartBarIcon } from "@phosphor-icons/react/dist/ssr/ChartBar";
import { WalletIcon } from "@phosphor-icons/react/dist/ssr/Wallet";
import { ReceiptIcon } from "@phosphor-icons/react/dist/ssr/Receipt";
import { PaletteIcon } from "@phosphor-icons/react/dist/ssr/Palette";
import { TranslateIcon } from "@phosphor-icons/react/dist/ssr/Translate";
import { ImageIcon } from "@phosphor-icons/react/dist/ssr/Image";
import { FireIcon } from "@phosphor-icons/react/dist/ssr/Fire";
import { WarningIcon } from "@phosphor-icons/react/dist/ssr/Warning";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";
import { QrCodeIcon } from "@phosphor-icons/react/dist/ssr/QrCode";
import { DeviceMobileIcon } from "@phosphor-icons/react/dist/ssr/DeviceMobile";
import { SquaresFourIcon } from "@phosphor-icons/react/dist/ssr/SquaresFour";
import { FileXlsIcon } from "@phosphor-icons/react/dist/ssr/FileXls";
import { CarIcon } from "@phosphor-icons/react/dist/ssr/Car";
import { MapPinIcon } from "@phosphor-icons/react/dist/ssr/MapPin";
import { UserCircleIcon } from "@phosphor-icons/react/dist/ssr/UserCircle";
import { UsersIcon } from "@phosphor-icons/react/dist/ssr/Users";
import { ArmchairIcon } from "@phosphor-icons/react/dist/ssr/Armchair";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/ssr/PencilSimple";
import s from "./_home/home.module.css";
import MenuStage, { type StageMenu } from "./_home/menu-stage";
import LiveVideo from "./_home/live-video";
import OrderChat from "./_home/order-chat";
import DesignRail from "./_home/design-rail";
import RefTag from "./_home/ref-tag";
import { EMAIL, PHONES, waLink, telLink, mailLink, menuHref } from "./_home/contact";

export const metadata: Metadata = {
  title: "MenuLink · منيو رقمي حيّ لمطعمك",
  description: "منيو رقمي بتصميم يشبه مطعمك: فيديو وصور وسعرات، عربي وإنجليزي، وطلبات تصلك على واتساب. تعدّله بنفسك من جوالك.",
};

// Real client menus (owner approved 2026-12-13), captured from the live menus. One entry per distinct design:
// Mazaj uses the same heritage design as Coffee Secret, so it is only in the live-menus list. Ordering menus (KO-KO) are shown
// without a link: a visitor trying it would send a real order to a real restaurant.
const STAGE: StageMenu[] = [
  { slug: "inhale", name: "إنهيل", kind: "فيديو في الواجهة ومقاطع من المطبخ", img: "/home/menu-inhale.webp" },
  { slug: "wadi-almusafir", name: "وادي المسافر", kind: "لاونج داكن بلمسة ذهبية", img: "/home/menu-wadi.webp" },
  { slug: "koko", name: "KO-KO Chicky Licky", kind: "طلب مباشر على واتساب", img: "/home/menu-koko-order.webp", link: false },
  { slug: "coffee-secret", name: "سر القهوة", kind: "منيو تراثي بالعربي والإنجليزي", img: "/home/menu-coffee-secret.webp" },
];

const LIVE_MENUS: { slug: string; name: string; link?: boolean }[] = [
  { slug: "inhale", name: "إنهيل" },
  { slug: "wadi-almusafir", name: "وادي المسافر" },
  { slug: "mazaj-almosafer", name: "مزاج المسافر · فرعين" },
  { slug: "coffee-secret", name: "سر القهوة" },
  { slug: "koko", name: "KO-KO", link: false },
];

const RAIL: { slug: string; name: string; kind: string; img: string; link?: boolean }[] = [
// The same four designs as the hero, but an inner screen of each, so the two sections never repeat a picture.
  { slug: "wadi-almusafir", name: "وادي المسافر", kind: "أسعار بإطار سداسي ذهبي", img: "/home/menu-wadi-list.webp" },
  { slug: "inhale", name: "إنهيل", kind: "صور كاملة وسعرات لكل صنف", img: "/home/menu-inhale-list.webp" },
  { slug: "coffee-secret", name: "سر القهوة", kind: "اسم كل صنف بالعربي والإنجليزي", img: "/home/menu-coffee-secret-list.webp" },
  { slug: "koko", name: "KO-KO", kind: "أحجام ووجبات وسلة طلب", img: "/home/menu-koko-order-list.webp", link: false },
];

type Feature = { Icon: typeof StarIcon; name: string; body: string; isNew?: boolean };

// Checked against every layout in app/m/[slug]: only what all of them show is listed here.
const IN_EVERY_MENU: Feature[] = [
  { Icon: PaletteIcon, name: "تصميم على هوية مطعمك", body: "ألوانك وصورك." },
  { Icon: ImageIcon, name: "صورة لكل صنف", body: "تختارها من جوالك أو تبحث عنها من اللوحة." },
  { Icon: FireIcon, name: "سعرات حرارية لكل صنف", body: "حسب متطلبات هيئة الغذاء والدواء." },
  { Icon: QrCodeIcon, name: "رمز QR وبوستر للطباعة", body: "جاهز للطاولات والواجهة." },
  { Icon: SquaresFourIcon, name: "لوحة تحكم من جوالك", body: "أي تعديل يظهر للزبون فوراً، بدون إعادة طباعة." },
];

// Available in some designs only (garden-editorial has search; three designs are bilingual).
const BY_DESIGN: Feature[] = [
  { Icon: TranslateIcon, name: "عربي وإنجليزي", body: "اسم الصنف ووصفه باللغتين." },
  { Icon: MagnifyingGlassIcon, name: "بحث داخل المنيو", body: "يلقى صنفه بدون ما يتصفح كل شي." },
  { Icon: WarningIcon, name: "مسببات الحساسية لكل صنف", body: "تنبيه واضح تحت كل صنف." },
];

const FOR_ORDERS: Feature[] = [
  { Icon: WhatsappLogoIcon, name: "الطلب يوصلك واتساب", body: "مرتّب بالأصناف والكميات والمجموع، بدون عمولة." },
  { Icon: CarIcon, name: "توصيل، استلام، محلي، وسيارة", body: "الزبون يختار طريقة استلامه." },
  { Icon: ArmchairIcon, name: "رمز لكل طاولة", body: "الطلب يوصلك ومعه رقم الطاولة." },
  { Icon: MapPinIcon, name: "متابعة الطلب", body: "الزبون يشوف حالة طلبه أول بأول." },
  { Icon: UserCircleIcon, name: "حساب للزبون", body: "دخول بقوقل يحفظ طلباته، أو يطلب كزائر بدون حساب." },
  { Icon: UsersIcon, name: "سجل العملاء", body: "مقسّمين: مميزون، دائمون، جدد، وغائبون." },
  { Icon: DeviceMobileIcon, name: "يتثبت على جوال الزبون", body: "يفتح مثل التطبيق، بدون متجر." },
  { Icon: FileXlsIcon, name: "تقارير Excel", body: "الطلبات والعملاء في ملف جاهز." },
];

const ADD_ONS: Feature[] = [
  { Icon: FilmStripIcon, name: "فيديوهات المنيو", body: "مع تصميم الفيديو: غيّر فيديو الواجهة والمقاطع بنفسك.", isNew: true },
  { Icon: StarIcon, name: "رمز تقييم قوقل", body: "بوستر للطاولات، وبانر داخل المنيو في بعض التصاميم." },
  { Icon: TrophyIcon, name: "الولاء والنقاط", body: "نقاط على كل طلب، مستويات، ومكافأة ترحيب." },
  { Icon: BellRingingIcon, name: "إشعارات للجوال", body: "أرسل عرضك لشريحة من عملائك." },
  { Icon: BellIcon, name: "مركز الإشعارات", body: "صفحة تنبيهات للزبون داخل المنيو." },
  { Icon: StorefrontIcon, name: "الفروع", body: "لكل فرع واتساب وعنوان وأوقات مستقلة." },
  { Icon: UsersThreeIcon, name: "الفريق", body: "حسابات دخول لموظفينك، وصفحات المالك تبقى له." },
  { Icon: MopedIcon, name: "السائقون", body: "عيّن سائق لكل طلب وتابع التسوية." },
  { Icon: PolygonIcon, name: "نطاق التوصيل", body: "رسوم وحد أدنى لكل نطاق على الخريطة." },
  { Icon: ChartBarIcon, name: "تقارير متقدمة", body: "حسب الفرع والسائق ونوع الطلب والفترة." },
  { Icon: WalletIcon, name: "حسابات الفروع", body: "إيرادات كل فرع ومقارنة الأداء." },
  { Icon: ReceiptIcon, name: "ترقيم يومي للطلبات", body: "رقم يبدأ مع يوم العمل، مو منتصف الليل." },
];

function FeatureRow({ f }: { f: Feature }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="shrink-0 w-10 h-10 rounded-2xl grid place-items-center bg-secondary-container text-on-secondary-container">
        <f.Icon size={20} weight="duotone" />
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-display font-extrabold text-on-surface">
          {f.name}
          {f.isNew && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container">جديد</span>}
        </span>
        <span className="block text-sm text-on-surface-variant leading-relaxed">{f.body}</span>
      </span>
    </li>
  );
}

function WaButton({ big = false, label = "تواصل معنا" }: { big?: boolean; label?: string }) {
  return (
    <a
      href={waLink()}
      target="_blank"
      rel="noopener"
      className={`${s.btn} rounded-full bg-primary-container text-on-primary-container font-display font-extrabold shadow-[0_14px_30px_-12px_rgb(var(--md-primary-container)/0.7)] ${big ? "h-14 px-8 text-lg" : "h-11 px-5 text-sm"}`}
    >
      <WhatsappLogoIcon size={big ? 24 : 18} weight="fill" />
      {label}
    </a>
  );
}

export default function Home() {
  return (
    <main dir="rtl" className={`${s.page} min-h-screen bg-surface text-on-surface`}>
      <RefTag />
      {/* NAV · floating pill */}
      <header className="sticky top-3 z-50 px-3">
        <nav className="mx-auto max-w-5xl h-16 flex items-center justify-between gap-3 rounded-full border border-outline-variant bg-surface-lowest/85 backdrop-blur-md ps-3 pe-2 shadow-[0_10px_30px_-18px_rgb(var(--md-scrim)/0.5)]">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <Image src="/menulink-logo.png" alt="" width={36} height={36} className="rounded-xl" />
            <span className="font-display font-black text-lg tracking-tight" lang="en" dir="ltr">MenuLink</span>
          </Link>
          <div className="hidden md:flex items-center gap-1 text-sm font-bold text-on-surface-variant">
            <a href="#designs" className="px-3 py-2 rounded-full hover:bg-surface-container">التصاميم</a>
            <a href="#videos" className="px-3 py-2 rounded-full hover:bg-surface-container">فيديوهات المنيو</a>
            <a href="#features" className="px-3 py-2 rounded-full hover:bg-surface-container">المميزات</a>
            <Link href="/admin/login" className="px-3 py-2 rounded-full hover:bg-surface-container">دخول المطاعم</Link>
          </div>
          <WaButton />
        </nav>
      </header>

      {/* HERO · text + 3D stage of real menus */}
      <section className="mx-auto max-w-6xl px-5 pt-8 md:pt-12 pb-12 md:pb-16 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-6 lg:gap-10 items-center">
        <div className="min-w-0">
          <a href="#videos" className="inline-flex items-center gap-2 min-h-10 rounded-full bg-surface-lowest border border-outline-variant px-3 py-1.5 text-xs font-bold text-on-surface-variant hover:bg-surface-container">
            <span className={s.pulse} aria-hidden />
            جديد: فيديوهات المنيو تغيّرها بنفسك
          </a>
          <h1 className={`${s.display} font-display font-black text-[2.6rem] leading-[1.2] md:text-6xl md:leading-[1.15] mt-5`}>
            منيو{" "}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/home/dish-b.webp" alt="" className={s.chip} />{" "}
            يبيع عنك، وطلبات{" "}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/home/dish-c.webp" alt="" className={s.chip} />{" "}
            تصلك على <span className="text-primary">واتساب</span>
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-on-surface-variant max-w-xl">
            قائمة رقمية بتصميم يشبه مطعمك: فيديو وصور وسعرات، بالعربي والإنجليزي. الزبون يمسح الرمز ويطلب، وأنت تعدّل كل شي من جوالك.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <WaButton big />
            <a href={telLink(PHONES[0].e164)} className="inline-flex items-center min-h-10 text-sm font-bold text-on-surface-variant hover:text-on-surface">
              أو اتصل: <span dir="ltr" className="font-display">{PHONES[0].display}</span>
            </a>
          </div>
        </div>
        <MenuStage menus={STAGE} />
      </section>

      {/* LIVE MENUS · real names */}
      <section className="mx-auto max-w-6xl px-5 pb-6">
        <div className="rounded-3xl border border-outline-variant bg-surface-lowest px-5 py-4 flex flex-col md:flex-row md:items-center gap-3">
          <p className="shrink-0 flex items-center gap-2 text-sm font-bold text-on-surface-variant">
            <span className={s.pulse} aria-hidden /> منيوهات شغّالة الآن
          </p>
          <ul className="flex flex-wrap gap-2">
            {LIVE_MENUS.map((m) => (
              <li key={m.slug}>
                {m.link === false ? (
                  <span className="inline-flex items-center min-h-10 rounded-full bg-surface-container px-3 py-1.5 text-sm font-bold text-on-surface">{m.name}</span>
                ) : (
                  <a href={menuHref(m.slug)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 min-h-10 rounded-full bg-surface-container px-3 py-1.5 text-sm font-bold text-on-surface hover:bg-surface-high">
                    {m.name} <ArrowUpLeftIcon size={13} weight="bold" className="opacity-50" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* HOW IT WORKS · steps + the WhatsApp order writing itself */}
      <section className="mx-auto max-w-6xl px-5 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        <div className={`${s.reveal} min-w-0`}>
          <h2 className={`${s.display} font-display font-black text-3xl md:text-5xl leading-tight`}>من المسح إلى الطلب، في دقيقة</h2>
          <ol className="mt-8 space-y-6">
            {[
              ["يمسح الرمز", "على الطاولة أو الواجهة أو من رابط في حسابك. المنيو يفتح على طول، بدون تحميل تطبيق."],
              ["يختار من المنيو", "صور وأسعار وسعرات وأحجام وإضافات. وإذا تبي منيو عرض فقط بدون طلبات، موجود."],
              ["الطلب يوصلك واتساب", "رسالة مرتبة فيها الأصناف والكميات والمجموع ونوع الاستلام، وتتابعها من لوحة التحكم."],
            ].map(([t, b], i) => (
              <li key={t} className="flex gap-4">
                <span className="shrink-0 w-11 h-11 rounded-2xl bg-primary-container text-on-primary-container grid place-items-center font-display font-black text-lg">{["١", "٢", "٣"][i]}</span>
                <span>
                  <span className="block font-display font-extrabold text-xl">{t}</span>
                  <span className="block mt-1 text-on-surface-variant leading-relaxed">{b}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className={`${s.reveal} max-w-md w-full mx-auto`}>
          <OrderChat />
        </div>
      </section>

      {/* DESIGNS · rail of real menus swinging in 3D */}
      <section id="designs" className="py-16 md:py-20 bg-surface-container scroll-mt-24">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className={`${s.display} ${s.reveal} font-display font-black text-3xl md:text-5xl leading-tight`}>كل مطعم بشكله</h2>
          <p className={`${s.reveal} mt-3 text-lg text-on-surface-variant max-w-2xl`}>ما عندنا قالب واحد للكل. نبني المنيو على هوية مطعمك، وهذي منيوهات حقيقية شغّالة.<span className="lg:hidden"> اسحب وشوف.</span></p>
        </div>
        <DesignRail>
          {RAIL.map((m, i) => {
            const body = (
              <>
                <div className={s.railShot}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.img} alt={`منيو ${m.name}`} width={720} height={1558} loading="lazy" decoding="async" />
                </div>
                <p className="mt-4 font-display font-extrabold flex items-center gap-1">
                  {m.name} {m.link !== false && <ArrowUpLeftIcon size={14} weight="bold" className="opacity-40 group-hover:opacity-100" />}
                </p>
                <p className="text-sm text-on-surface-variant">{m.kind}</p>
              </>
            );
            return (
              <li key={m.slug + i} className={s.railItem}>
                {m.link === false ? body : (
                  <a href={menuHref(m.slug)} target="_blank" rel="noopener" className="block group">{body}</a>
                )}
              </li>
            );
          })}
        </DesignRail>
      </section>

      {/* VIDEOS · dark band, new add-on, real clips */}
      <section id="videos" className="bg-scrim text-surface py-16 md:py-24 scroll-mt-24">
        <div className="mx-auto max-w-6xl px-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-10 items-center">
          <div className={`${s.reveal} min-w-0`}>
            <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-primary-container text-on-primary-container">جديد</span>
            <h2 className={`${s.display} font-display font-black text-3xl md:text-5xl leading-tight mt-4`}>فيديوهات المنيو، تغيّرها بنفسك</h2>
            <p className="mt-4 text-lg leading-relaxed text-surface/75">
              فيديو في واجهة المنيو، وستة مقاطع «من مطبخنا» تتحرك بين الأصناف. تختار المقطع من جوالك، تقصّه، تشوفه قبل النشر، وإذا ما عجبك ترجع للأصلي بضغطة.
            </p>
            <ul className="mt-6 space-y-2 text-surface/85">
              {["المقطع يتجهّز على جوالك قبل الرفع، فيرفع بسرعة", "كل مقطع يفتح صنف أو قسم معيّن في المنيو", "معاينة كاملة قبل ما يشوفها الزبون"].map((t) => (
                <li key={t} className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-primary-container" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)] gap-3 items-center">
            <figure className={`${s.tile} ${s.tiltIn} aspect-[4/5]`}>
              <LiveVideo src="/home/reel-v60.mp4" poster="/home/reel-v60.webp" label="مقطع من منيو إنهيل" />
            </figure>
            <figure className={`${s.tile} ${s.tiltIn} aspect-[480/760]`}>
              <LiveVideo src="/home/clip-video-trim.mp4" poster="/home/clip-video-trim.webp" label="قصّ مقطع من لوحة التحكم" />
            </figure>
            <figure className={`${s.tile} ${s.tiltIn} aspect-[4/5]`}>
              <LiveVideo src="/home/reel-crepe.mp4" poster="/home/reel-crepe.webp" label="مقطع من منيو إنهيل" />
            </figure>
            <p className="text-center text-xs text-surface/60">منيو الزبون</p>
            <p className="text-center text-xs text-surface/60">لوحة التحكم</p>
            <p className="text-center text-xs text-surface/60">منيو الزبون</p>
          </div>
        </div>
      </section>

      {/* ADMIN · the new panel, real recording */}
      <section className="mx-auto max-w-6xl px-5 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-10 items-center">
        <div className="order-2 lg:order-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 items-start">
          <figure className={`${s.tile} ${s.tiltIn} aspect-[480/760] bg-surface-lowest`}>
            <LiveVideo src="/home/clip-menu-toggle.mp4" poster="/home/clip-menu-toggle.webp" label="إخفاء صنف من المنيو بضغطة" />
          </figure>
          <div className="grid gap-4 mt-10">
            <figure className={`${s.tile} ${s.tiltIn} aspect-[720/1140] bg-surface-lowest`}>
              <Image src="/home/admin-item.webp" alt="تعديل صورة الصنف من لوحة التحكم" width={720} height={1140} sizes="(min-width: 1024px) 260px, 45vw" />
            </figure>
            <figure className={`${s.tile} ${s.tiltIn} aspect-[720/1140] bg-surface-lowest`}>
              <Image src="/home/admin-nutrition.webp" alt="السعرات ومسببات الحساسية لكل صنف" width={720} height={1140} sizes="(min-width: 1024px) 260px, 45vw" />
            </figure>
          </div>
        </div>
        <div className={`${s.reveal} order-1 lg:order-2 min-w-0`}>
          <h2 className={`${s.display} font-display font-black text-3xl md:text-5xl leading-tight`}>لوحة تحكم بحجم جيبك</h2>
          <p className="mt-4 text-lg leading-relaxed text-on-surface-variant">اللوحة الجديدة مصممة للجوال أول. تعدّل وأنت في المطبخ، والتغيير يظهر للزبون فوراً.</p>
          <ul className="mt-6 divide-y divide-outline-variant">
            {[
              [PencilSimpleIcon, "غيّر السعر أو أخفِ صنف خلص، بضغطة"],
              [ImageIcon, "دوّر صورة للصنف أو ارفعها من جوالك"],
              [SquaresFourIcon, "أحجام وإضافات وملاحظة من الزبون"],
              [FireIcon, "سعرات ومسببات حساسية لكل صنف"],
              [WhatsappLogoIcon, "الطلبات توصلك لحظياً، مع سجل عملائك"],
            ].map(([Icon, t]) => {
              const I = Icon as typeof StarIcon;
              return (
                <li key={t as string} className="flex items-center gap-3 py-3 font-bold">
                  <I size={22} weight="duotone" className="text-primary shrink-0" /> {t as string}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* FEATURES · grouped: included / for orders / add-ons */}
      <section id="features" className="bg-surface-container py-16 md:py-24 scroll-mt-24">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className={`${s.display} ${s.reveal} font-display font-black text-3xl md:text-5xl leading-tight max-w-3xl`}>كل اللي تحتاجه، والباقي تضيفه وقت ما تبي</h2>
          <div className="mt-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-5">
            <div className={`${s.reveal} rounded-[28px] bg-surface-lowest border border-outline-variant p-6 md:p-8`}>
              <h3 className="font-display font-black text-xl">في كل منيو</h3>
              <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0 divide-outline-variant">
                {IN_EVERY_MENU.map((f) => <FeatureRow key={f.name} f={f} />)}
              </ul>
              <h3 className="mt-6 pt-5 border-t border-outline-variant font-display font-black text-lg">وحسب التصميم اللي تختاره</h3>
              <ul className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6">
                {BY_DESIGN.map((f) => <FeatureRow key={f.name} f={f} />)}
              </ul>
            </div>
            <div className={`${s.reveal} rounded-[28px] bg-surface-lowest border border-outline-variant p-6 md:p-8`}>
              <h3 className="font-display font-black text-xl">للمطاعم اللي تستقبل طلبات</h3>
              <ul className="mt-2 divide-y divide-outline-variant">
                {FOR_ORDERS.map((f) => <FeatureRow key={f.name} f={f} />)}
              </ul>
            </div>
          </div>
          <div className={`${s.reveal} mt-5 rounded-[28px] bg-surface-lowest border border-outline-variant p-6 md:p-8`}>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h3 className="font-display font-black text-xl">خدمات إضافية تفعّلها متى ما احتجت</h3>
              <p className="text-sm text-on-surface-variant">تحتاج شي خاص؟ نبنيه لك حسب طلبك.</p>
            </div>
            <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6">
              {ADD_ONS.map((f) => <FeatureRow key={f.name} f={f} />)}
            </ul>
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section className="mx-auto max-w-6xl px-5 py-16 md:py-20">
        <div className={`${s.reveal} rounded-[32px] border border-outline-variant bg-surface-lowest p-8 md:p-12 grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-6 items-center`}>
          <div>
            <h2 className={`${s.display} font-display font-black text-3xl md:text-4xl`}>الأسعار</h2>
            <p className="mt-3 text-lg leading-relaxed text-on-surface-variant">
              كل مطعم وله باقة على قد احتياجه: منيو عرض فقط، أو منيو بطلبات، مع الخدمات اللي تختارها. كلّمنا ونرسل لك العرض.
            </p>
          </div>
          <div className="md:justify-self-end"><WaButton big label="اطلب عرض سعر" /></div>
        </div>
      </section>

      {/* CONTACT · numbers only, no names */}
      <section id="contact" className="bg-primary-container text-on-primary-container py-16 md:py-20 scroll-mt-24">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className={`${s.display} font-display font-black text-3xl md:text-5xl`}>خلّنا نجهّز منيوك</h2>
          <p className="mt-3 text-lg">اضغط واتساب وتوصلنا رسالة جاهزة، أو اتصل مباشرة.</p>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PHONES.map((p) => (
              <div key={p.e164} className="rounded-3xl bg-surface-lowest text-on-surface p-5">
                <p className="font-display font-black text-2xl" dir="ltr" style={{ textAlign: "right" }}>{p.display}</p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <a href={waLink(p.e164)} target="_blank" rel="noopener" className={`${s.btn} h-12 rounded-full bg-primary-container text-on-primary-container font-bold`}>
                    <WhatsappLogoIcon size={20} weight="fill" /> واتساب
                  </a>
                  <a href={telLink(p.e164)} className={`${s.btn} h-12 rounded-full bg-secondary-container text-on-secondary-container font-bold`}>
                    <PhoneIcon size={20} weight="fill" /> اتصال
                  </a>
                </div>
              </div>
            ))}
            <div className="rounded-3xl bg-surface-lowest text-on-surface p-5 flex flex-col justify-between">
              <p className="font-display font-black text-lg break-all" dir="ltr" style={{ textAlign: "right" }}>{EMAIL}</p>
              <a href={mailLink} className={`${s.btn} mt-4 h-12 rounded-full bg-secondary-container text-on-secondary-container font-bold`}>
                <EnvelopeSimpleIcon size={20} weight="fill" /> راسلنا بالإيميل
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER · one line */}
      <footer className="mx-auto max-w-6xl px-5 py-8 flex flex-wrap items-center justify-between gap-3 text-sm text-on-surface-variant">
        <span className="flex items-center gap-2">
          <Image src="/menulink-logo.png" alt="" width={24} height={24} className="rounded-lg" />
          <span lang="en" dir="ltr">MenuLink © 2026</span> · صُنع في الرياض
        </span>
        <Link href="/admin/login" className="inline-flex items-center min-h-10 font-bold hover:text-on-surface">دخول المطاعم</Link>
      </footer>
    </main>
  );
}
