import { redirect } from "next/navigation";
import Image from "next/image";
import { getCurrentUser } from "@/lib/auth";
import LoginForm from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const u = await getCurrentUser();
  if (u?.role === "restaurant_owner" && u.restaurant_id) redirect("/admin");
  if (u?.role === "platform_admin") redirect("/ops");

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 bg-surface">
      <div className="w-full max-w-sm bg-surface-lowest rounded-[28px] p-8">
        <Image src="/menulink-logo.png" alt="MenuLink" width={80} height={80} className="rounded-3xl mb-3 shadow-md" />
        <h1 className="text-2xl font-bold text-primary mb-1">MenuLink</h1>
        <p className="text-sm text-on-surface-variant mb-6">دخول مالك المطعم</p>

        {searchParams.error === "unauthorized" && (
          <p className="mb-4 rounded-2xl bg-error-container text-on-error-container text-sm p-3">
            هذا الحساب غير مرتبط بأي مطعم. اتصل بمشغّل المنصة.
          </p>
        )}
        {searchParams.error === "invalid" && (
          <p className="mb-4 rounded-2xl bg-error-container text-on-error-container text-sm p-3">
            الإيميل أو كلمة المرور غير صحيحة.
          </p>
        )}

        <LoginForm />
      </div>
    </main>
  );
}
