"use client";

import { useEffect, useState } from "react";
import {
  BountyCard,
  SkeletonCard,
  StatusFilter,
} from "@/components";
import { useEventStream } from "@/hooks/useEventStream";
import { listBounties } from "@/lib/contracts/bountyEscrow";
import { CONTRACTS } from "@/lib/contracts/config";
import type { Bounty, FilterState } from "@/types";

export default function BoardPage() {
  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterState>({ status: "all", search: "" });

  // Event streaming — auto-refresh when new bounties appear.
  const { latestEvent } = useEventStream(CONTRACTS.bountyEscrow);

  // Initial fetch + re-fetch on new events.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      const result = await listBounties(
        filter.status === "all" ? undefined : filter.status,
      );
      if (!cancelled) {
        if (result.ok) {
          setBounties(result.data);
        } else {
          setError(result.error.humanMessage);
        }
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [filter.status, latestEvent]);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Bounty Board</h1>
        <StatusFilter
          current={filter.status}
          onChange={(status) => setFilter((f) => ({ ...f, status }))}
        />
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Loading skeletons */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {/* Bounty list */}
      {!loading && bounties.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {bounties.map((b) => (
            <BountyCard key={b.id} bounty={b} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && bounties.length === 0 && !error && (
        <div className="text-center py-16 text-gray-500">
          <p className="text-lg mb-2">No bounties found</p>
          <p className="text-sm">
            {filter.status !== "all"
              ? "Try a different filter or check back later."
              : "Be the first to post a bounty!"}
          </p>
        </div>
      )}

      {/* Live indicator */}
      <div className="fixed bottom-4 left-4 z-30 hidden md:flex items-center gap-2 text-xs text-gray-400">
        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
        Live updates
      </div>
    </div>
  );
}
