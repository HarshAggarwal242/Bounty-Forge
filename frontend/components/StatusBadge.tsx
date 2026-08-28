import type { BountyStatus } from "@/types";

const STYLES: Record<BountyStatus, string> = {
  created: "bg-gray-100 text-gray-700 border-gray-300",
  funded: "bg-blue-100 text-blue-700 border-blue-300",
  submitted: "bg-yellow-100 text-yellow-700 border-yellow-300",
  approved: "bg-emerald-100 text-emerald-700 border-emerald-300",
  disputed: "bg-red-100 text-red-700 border-red-300",
  resolved: "bg-purple-100 text-purple-700 border-purple-300",
  cancelled: "bg-gray-100 text-gray-500 border-gray-200",
};

const LABELS: Record<BountyStatus, string> = {
  created: "Open",
  funded: "Funded",
  submitted: "Submitted",
  approved: "Approved",
  disputed: "Disputed",
  resolved: "Resolved",
  cancelled: "Cancelled",
};

export function StatusBadge({ status }: { status: BountyStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${STYLES[status]}`}
    >
      {LABELS[status]}
    </span>
  );
}
