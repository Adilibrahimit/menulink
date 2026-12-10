"use client";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { Line, Bar } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

type DailyPoint = { day: string; orders: number; revenue: number };

export default function DashboardChart({ data }: { data: DailyPoint[] }) {
  // Gregorian + Latin digits (plain "ar-SA" can render Hijri). Noon UTC keeps the
  // YYYY-MM-DD day from shifting across a timezone boundary.
  const labels = data.map((d) =>
    new Date(`${d.day}T12:00:00Z`).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    })
  );

  const revenueData = {
    labels,
    datasets: [
      {
        label: "الإيراد (ر.س)",
        data: data.map((d) => Number(d.revenue) || 0),
        borderColor: "rgb(211 32 39)" /* --md-primary-container */,
        backgroundColor: "rgb(211 32 39 / 0.15)",
        fill: true,
        tension: 0.3,
        pointRadius: 3,
      },
    ],
  };

  const ordersData = {
    labels,
    datasets: [
      {
        label: "عدد الطلبات",
        data: data.map((d) => d.orders),
        backgroundColor: "rgb(31 26 26)" /* --md-on-surface */,
        borderRadius: 6,
      },
    ],
  };

  const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { rtl: true },
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      y: { beginAtZero: true, ticks: { font: { size: 11 } } },
    },
  } as const;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="rounded-2xl border border-outline-variant bg-surface-lowest p-4">
        <h2 className="mb-3 font-display text-base font-bold">الإيراد · آخر ١٤ يوم</h2>
        <div className="h-56">
          <Line data={revenueData} options={commonOptions} />
        </div>
      </section>

      <section className="rounded-2xl border border-outline-variant bg-surface-lowest p-4">
        <h2 className="mb-3 font-display text-base font-bold">الطلبات · آخر ١٤ يوم</h2>
        <div className="h-56">
          <Bar data={ordersData} options={commonOptions} />
        </div>
      </section>
    </div>
  );
}
