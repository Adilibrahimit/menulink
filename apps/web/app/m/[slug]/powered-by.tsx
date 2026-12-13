// Credit under every menu design, written for the restaurant owner who might be browsing as a diner.
// Opens our home page in a new tab with ?ref=<slug>, so the WhatsApp message there says which menu
// they came from (app/_home/ref-tag.tsx). Inherits the footer's colour and size; padding gives a tap area;
// letter-spacing is reset because some footers space letters, which breaks Arabic joining.
export function PoweredBy({ slug, lang = "ar" }: { slug: string; lang?: "ar" | "en" }) {
  return (
    <a
      href={`/?ref=${encodeURIComponent(slug)}`}
      target="_blank"
      rel="noopener"
      style={{ color: "inherit", display: "inline-block", padding: "8px 4px", textUnderlineOffset: 3, letterSpacing: "normal" }}
      className="hover:underline focus-visible:underline"
    >
      {lang === "en" ? "Want a menu like this?" : "منيو مثل هذا لمطعمك؟"}{" "}
      <span lang="en" dir="ltr" style={{ fontWeight: 700 }}>MenuLink</span>
    </a>
  );
}
