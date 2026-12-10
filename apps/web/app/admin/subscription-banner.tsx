import { createClient } from "@/lib/supabase-server";
import { Notice } from "./_ui/kit";
import { dateAr, sar } from "./_lib/format";

// Server component that fetches the tenant's subscription and renders a
// status banner above the admin shell when it's anything other than 'active'.
// Owner sees it on every /admin page. Amber = pending, red = overdue/cancelled (DESIGN.md §2).
export default async function SubscriptionBanner({ restaurantId }: { restaurantId: string }) {
  const sb = createClient();
  const { data: sub } = await sb
    .from("subscriptions")
    .select("status, plan, amount_sar, current_period_end")
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (!sub || sub.status === "active") return null;

  if (sub.status === "pending_payment") {
    return (
      <Notice tone="warn" title="بانتظار الدفع">
        حوّل {sar(sub.amount_sar)} لتفعيل المطعم، ثم تواصل مع فريق MenuLink لتأكيد الدفع.
      </Notice>
    );
  }
  if (sub.status === "overdue") {
    const exp = sub.current_period_end ? dateAr(sub.current_period_end) : "—";
    return (
      <Notice tone="error" title="الاشتراك متأخر">
        انتهت فترة الاشتراك في {exp}. القائمة مخفية عن العملاء حتى يتجدد الدفع.
      </Notice>
    );
  }
  if (sub.status === "cancelled") {
    return (
      <Notice tone="error" title="الاشتراك ملغي">
        لإعادة تفعيل المطعم تواصل مع فريق MenuLink.
      </Notice>
    );
  }
  return null;
}
