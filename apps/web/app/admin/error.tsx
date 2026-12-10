"use client";

import { useEffect } from "react";
import { ArrowClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ArrowClockwise";
import { Notice, btn } from "./_ui/kit";

// Error boundary for admin pages. Never shows error.message to the owner:
// it is English and technical. The details go to the console for us.
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="space-y-4">
      <Notice tone="error" title="تعذّر تحميل الصفحة">
        صار خطأ أثناء تحميل البيانات. تأكد من الاتصال وحاول مرة ثانية.
      </Notice>
      <button type="button" onClick={reset} className={btn("primary")}>
        <ArrowClockwiseIcon size={18} aria-hidden />
        حاول مرة ثانية
      </button>
    </div>
  );
}
