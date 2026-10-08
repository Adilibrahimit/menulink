import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { buildCssVars } from "@/lib/themes";
import BranchWhatsApp, { ContactCard } from "./branch-whatsapp";

export default async function ContactPage({
  params,
}: {
  params: { slug: string };
}) {
  const sb = createClient();
  const { data: restaurant } = await sb
    .from("restaurants")
    .select("id, slug, name, primary_color, background_color, whatsapp_phone, contact_email, instagram_handle, tiktok_handle")
    .eq("slug", params.slug)
    .single();
  if (!restaurant) notFound();

  const cssVars = buildCssVars(params.slug, {
    primary_color: restaurant.primary_color || "#ac0015",
    background_color: restaurant.background_color || "#fff8f6",
  });

  // Branch mode (2+ active branches): WhatsApp is a branch's number, picked on
  // the client from the remembered branch (BranchWhatsApp).
  const { data: branchRows, error: branchErr } = await sb
    .from("restaurant_branches")
    .select("slug, whatsapp, is_default")
    .eq("restaurant_id", restaurant.id)
    .eq("is_active", true)
    .order("sort_order");
  // A failed read must not look like "no branches" (that would show the
  // tenant-level number on a multi-branch tenant) — same rule as page.tsx.
  if (branchErr) throw new Error(`restaurant_branches read failed: ${branchErr.message}`);
  const branchPhones = branchRows && branchRows.length > 1 ? branchRows : [];
  const restaurantPhone = restaurant.whatsapp_phone || "";

  return (
    <div dir="rtl" style={cssVars} className="min-h-[100dvh] bg-[var(--bg)]">
      <header className="bg-[var(--brand)] text-white px-5 py-4 flex items-center gap-3">
        <a href={`/m/${restaurant.slug}/account`} className="text-2xl">←</a>
        <h1
          className="font-extrabold text-lg leading-tight"
          style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}
        >
          اتصل بنا
        </h1>
      </header>

      <main className="px-4 py-5 space-y-3">
        {/* WhatsApp */}
        <BranchWhatsApp restaurantId={restaurant.id} restaurantPhone={restaurantPhone} branches={branchPhones} kind="chat" />

        {/* Email */}
        {restaurant.contact_email && (
          <ContactCard
            href={`mailto:${restaurant.contact_email}`}
            icon="📧"
            title="البريد الإلكتروني"
            subtitle={restaurant.contact_email}
          />
        )}

        {/* Instagram */}
        {restaurant.instagram_handle && (
          <ContactCard
            href={`https://instagram.com/${restaurant.instagram_handle}`}
            icon="📸"
            title="انستقرام"
            subtitle={`@${restaurant.instagram_handle}`}
          />
        )}

        {/* TikTok */}
        {restaurant.tiktok_handle && (
          <ContactCard
            href={`https://tiktok.com/@${restaurant.tiktok_handle}`}
            icon="🎵"
            title="تيك توك"
            subtitle={`@${restaurant.tiktok_handle}`}
          />
        )}

        {/* Complaints */}
        <BranchWhatsApp restaurantId={restaurant.id} restaurantPhone={restaurantPhone} branches={branchPhones} kind="complaint" />

        <a
          href={`/m/${restaurant.slug}`}
          className="block w-full h-12 rounded-2xl bg-[var(--brand)] text-white text-center text-base font-extrabold leading-[3rem] active:translate-y-px shadow-md mt-4"
          style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}
        >
          تصفح القائمة
        </a>
      </main>
    </div>
  );
}
