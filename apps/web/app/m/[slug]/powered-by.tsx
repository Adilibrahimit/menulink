// "Powered by MenuLink" under every menu design: opens our home page in a new tab so the
// customer keeps the menu open. Inherits the footer's colour and size; padding gives a tap area.
export function PoweredBy() {
  return (
    <a
      href="/"
      target="_blank"
      rel="noopener"
      lang="en"
      dir="ltr"
      style={{ color: "inherit", display: "inline-block", padding: "8px 4px", textUnderlineOffset: 3 }}
      className="hover:underline focus-visible:underline"
    >
      Powered by MenuLink
    </a>
  );
}
