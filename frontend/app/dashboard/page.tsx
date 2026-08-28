"use client";

import { useEffect, useState } from "react";
import { BountyCard, SkeletonCard } from "@/components";
import { useWallet } from "@/hooks";
import { listBounties } from "@/lib/contracts/bountyEscrow";
import type { Bounty, ViewMode } from "@/types";

export default function DashboardPage() {
  const { isConnected, address } = useWallet();
  const [mode, setMode] = useState<ViewMode>("client");
  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isConnected || !address) {
      setLoading(false);
      return;
    }

    (async () => {
      const result = await listBounties();
      if (result.ok) {
        const filtered = result.data.filter((b) =>
          mode === "client"
            ? b.client === address
            : b.freelancer === address,
        );
        setBounties(filtered);
      }
      setLoading(false);
    })();
  }, [isConnected, address, mode]);

  if (!isConnected) {
    return (
      <div className="text-center py-16 text-gray-500">
        <p className="text-lg mb-2">Connect your wallet to view your dashboard</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Dashboard</h1>

      {/* Mode toggle */}
      <div className="flex gap-2 mb-6">
        {(["client", "freelancer"] as ViewMode[]).map((m) => (
          <button
            key={m}
            onClick={() => { setMode(m); setLoading(true); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              mode === m
                ? "bg-blue-600 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {m === "client" ? "My Bounties" : "My Submissions"}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {!loading && bounties.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {bounties.map((b) => (
            <BountyCard key={b.id} bounty={b} />
          ))}
        </div>
      )}

      {!loading && bounties.length === 0 && (
        <div className="text-center py-16 text-gray-500">
          <p className="text-lg mb-2">No bounties found</p>
          <p className="text-sm">
            {mode === "client"
              ? "Post your first bounty to get started!"
              : "No submitted work yet."}
          </p>
        </div>
      )}
    </div>
  );
}
