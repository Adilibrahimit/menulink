import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase-server";
import { getEnabledAddons } from "@/lib/addons";
import { getTheme } from "@/lib/themes";
import type { Restaurant } from "@/lib/types";
import SubscriptionBanner from "./subscription-banner";
import { AdminShell } from "./_ui/shell";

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

  return (
    <AdminShell
      name={r?.name ?? "—"}
      email={me.email}
      displayOnly={r?.display_only_mode === true}
      isOwner={me.role === "restaurant_owner"}
      videoMenu={!!r?.slug && !!getTheme(r.slug).qm}
      enabledAddons={enabledAddons}
      banner={<SubscriptionBanner restaurantId={me.restaurant_id} />}
    >
      {children}
    </AdminShell>
  );
}
