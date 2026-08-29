"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { SkeletonBadge } from "@/components";
import { useEventStream } from "@/hooks/useEventStream";
import { getBadges, badgeCount } from "@/lib/contracts/reputationBadge";
import { CONTRACTS } from "@/lib/contracts/config";
import type { Badge } from "@/types";

function formatDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function truncateAddr(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export default function BadgesPage() {
  const params = useParams();
  const address = params.address as string;

  const [badges, setBadges] = useState<Badge[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const { latestEvent } = useEventStream(CONTRACTS.reputationBadge);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [badgesResult, countResult] = await Promise.all([
        getBadges(address),
        badgeCount(address),
      ]);
      if (!cancelled) {
        if (badgesResult.ok) setBadges(badgesResult.data);
        if (countResult.ok) setCount(countResult.data);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [address, latestEvent]);

  return (
    <div className="max-w-3xl mx-auto">
      {/* Profile header */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          Reputation Profile
        </h1>
        <p className="font-mono text-sm text-gray-500 mb-4">{address}</p>
        <div className="flex items-center gap-4">
          <div className="text-center">
            <div className="text-3xl font-bold text-blue-600">{count}</div>
            <div className="text-xs text-gray-500">Badges</div>
          </div>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonBadge key={i} />
          ))}
        </div>
      )}

      {/* Badge grid */}
      {!loading && badges.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className="bg-white border border-gray-200 rounded-xl p-4 text-center"
            >
              <div className="text-3xl mb-2">🏆</div>
              <div className="text-sm font-medium text-gray-900 capitalize mb-1">
                {badge.category}
              </div>
              <div className="text-xs text-gray-500">
                Bounty #{badge.bountyId}
              </div>
              <div className="text-xs text-gray-400 mt-1">
                {formatDate(badge.issuedAt)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty */}
      {!loading && badges.length === 0 && (
        <div className="text-center py-16 text-gray-500">
          <p className="text-lg mb-2">No badges yet</p>
          <p className="text-sm">
            Complete bounties to earn soulbound reputation badges.
          </p>
        </div>
      )}
    </div>
  );
}
