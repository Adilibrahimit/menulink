"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { btn, inputCls, labelCls } from "../_ui/kit";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const sb = createClient();
    const { error } = await sb.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError("الإيميل أو كلمة المرور غير صحيحة.");
      return;
    }
    router.replace("/admin");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" dir="ltr">
      {error && (
        <p className="rounded-2xl bg-error-container text-on-error-container text-sm p-3">{error}</p>
      )}
      <label className="block">
        <span className={`${labelCls} text-right`} dir="rtl">
          البريد الإلكتروني
        </span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputCls}
          placeholder="owner@restaurant.com"
        />
      </label>
      <label className="block">
        <span className={`${labelCls} text-right`} dir="rtl">
          كلمة المرور
        </span>
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputCls}
        />
      </label>
      <button
        type="submit"
        disabled={loading}
        className={`${btn("primary")} w-full`}
      >
        {loading ? "..." : "دخول"}
      </button>
    </form>
  );
}
