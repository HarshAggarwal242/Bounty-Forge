import Link from "next/link";
import { StatusBadge } from "./StatusBadge";
import type { Bounty } from "@/types";

/** Format a unix timestamp to a human-readable date. */
function formatDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Format a Stellar amount (smallest unit) to display. */
function formatAmount(amount: string): string {
  const num = BigInt(amount);
  // Assume 7 decimals (Stellar standard).
  const divisor = BigInt(10_000_000); const whole = num / divisor;
  const frac = num % divisor;
  if (frac === BigInt(0)) return whole.toLocaleString();
  return `${whole.toLocaleString()}.${frac.toString().padStart(7, "0").replace(/0+$/, "")}`;
}

/** Truncate a Stellar address for display. */
function truncateAddr(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function BountyCard({ bounty }: { bounty: Bounty }) {
  // eslint-disable-next-line react-hooks/purity
  const isUpcoming = bounty.deadline > Date.now() / 1000;
  const deadlineStr = formatDate(bounty.deadline);

  return (
    <Link
      href={`/board/${bounty.id}`}
      className="block border border-gray-200 rounded-xl p-5 hover:border-blue-300 hover:shadow-md transition-all duration-200"
    >
      <div className="flex items-start justify-between mb-2">
        <h3 className="text-lg font-semibold text-gray-900 truncate pr-4">
          {bounty.title}
        </h3>
        <StatusBadge status={bounty.status} />
      </div>

      <p className="text-sm text-gray-500 line-clamp-2 mb-3">
        {bounty.description}
      </p>

      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-3 text-gray-600">
          <span className="font-medium text-gray-900">
            {formatAmount(bounty.rewardAmount)} XLM
          </span>
          <span className="text-gray-400">•</span>
          <span className={isUpcoming ? "text-gray-600" : "text-red-500"}>
            Due {deadlineStr}
          </span>
        </div>

        <span className="text-xs text-gray-400">
          by {truncateAddr(bounty.client)}
        </span>
      </div>
    </Link>
  );
}
