// MenuLink's own contact details for the home page. Numbers only, no names, on purpose.
export const EMAIL = "id.menulink@gmail.com";

const MESSAGE = [
  "السلام عليكم 👋",
  "أبغى أستفسر عن MenuLink: منيو رقمي لمطعمي.",
  "",
  "اسم المطعم: ",
  "المدينة: ",
  "نوع النشاط (مطعم / مقهى / لاونج): ",
].join("\n");

export const PHONES = [
  { e164: "966504744517", display: "050 474 4517" },
  { e164: "966530503060", display: "053 050 3060" },
] as const;

export const waLink = (e164: string = PHONES[0].e164) => `https://wa.me/${e164}?text=${encodeURIComponent(MESSAGE)}`;
export const telLink = (e164: string) => `tel:+${e164}`;
export const mailLink = `mailto:${EMAIL}?subject=${encodeURIComponent("استفسار عن MenuLink")}`;

// Showcase menus. `?from=home` (with our home page as Referer) keeps prospects out of the restaurant's visit count (see /m/[slug]/page.tsx).
export const menuHref = (slug: string) => `/m/${slug}?from=home`;
