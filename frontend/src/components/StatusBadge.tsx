const COLORS: Record<string, string> = {
  saved:         "bg-gray-100 text-gray-600",
  applied:       "bg-blue-100 text-blue-700",
  interviewing:  "bg-amber-100 text-amber-700",
  offer_reject:  "bg-orange-100 text-orange-700",
  offer_accept:  "bg-green-100 text-green-700",
  reject:        "bg-red-100 text-red-600",
};

const LABELS: Record<string, string> = {
  saved:         "Saved",
  applied:       "Applied",
  interviewing:  "Interviewing",
  offer_reject:  "Offer — Rejected",
  offer_accept:  "Offer — Accepted",
  reject:        "Rejected",
};

export default function StatusBadge({ status }: { status: string }) {
  const color = COLORS[status] ?? "bg-gray-100 text-gray-500";
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${color}`}>
      {LABELS[status] ?? status}
    </span>
  );
}
