import { Skeleton } from "./_ui/kit";

// Shown inside the admin shell while a page's server data loads.
// Shape-neutral on purpose: a header, a stat row and one large block.
export default function AdminLoading() {
  return (
    <div className="space-y-6">
      <p role="status" className="sr-only">جاري التحميل…</p>
      <div className="space-y-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}
