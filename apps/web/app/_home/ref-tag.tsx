"use client";

// Visitors who tap the credit under a client's menu arrive as /?ref=<slug>. Add the source to every
// WhatsApp button's ready message, so each real lead tells us which menu brought it. Then drop the
// param from the address bar so a copied home link does not carry someone else's source.
import { useEffect } from "react";
import { REF_NAMES } from "./contact";

const KEY = "menulink:ref";

export default function RefTag() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get("ref");
    let ref: string | null = null;
    try {
      if (fromUrl && /^[a-z0-9-]{1,60}$/.test(fromUrl)) sessionStorage.setItem(KEY, fromUrl);
      ref = sessionStorage.getItem(KEY);
    } catch {
      ref = fromUrl && /^[a-z0-9-]{1,60}$/.test(fromUrl) ? fromUrl : null;
    }
    if (fromUrl) {
      url.searchParams.delete("ref");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    if (!ref) return;

    const line = `شفت المنيو عند: ${REF_NAMES[ref] ?? ref}`;
    document.querySelectorAll<HTMLAnchorElement>('a[href^="https://wa.me/"]').forEach((a) => {
      const u = new URL(a.href);
      const text = u.searchParams.get("text") ?? "";
      if (text.includes(line)) return;
      u.searchParams.set("text", `${text}\n${line}`);
      a.href = u.toString();
    });
  }, []);
  return null;
}
