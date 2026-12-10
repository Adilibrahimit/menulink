// Customer segments come from v_customer_rfm with English keys; owners see Arabic.
export const SEGMENT_AR: Record<string, string> = {
  Champion: "مميزون",
  Loyal: "دائمون",
  New: "جدد",
  "At-Risk": "مهددون بالغياب",
  Lost: "غائبون",
  Prospect: "محتملون",
};

export const segmentLabel = (key: string | null | undefined) =>
  key ? SEGMENT_AR[key] ?? key : "—";
