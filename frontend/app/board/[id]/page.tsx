"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { StatusBadge, TxButton, SkeletonDetail } from "@/components";
import { useWallet, useToasts } from "@/hooks";
import {
  getBounty,
  fundBounty,
  submitWork,
  approveWork,
  cancelBounty,
  raiseDispute,
} from "@/lib/contracts/bountyEscrow";
import type { Bounty } from "@/types";

function formatDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAmount(amount: string): string {
  const num = BigInt(amount);
  const whole = num / 10_000_000n;
  return whole.toLocaleString();
}

const STEPS = ["created", "funded", "submitted", "approved"] as const;

function Timeline({ status }: { status: string }) {
  const idx = STEPS.indexOf(status as (typeof STEPS)[number]);
  return (
    <div className="flex items-center gap-1 my-6">
      {STEPS.map((step, i) => (
        <div key={step} className="flex items-center">
          <div
            className={`h-3 w-3 rounded-full ${
              i <= idx ? "bg-blue-600" : "bg-gray-200"
            }`}
          />
          {i < STEPS.length - 1 && (
            <div
              className={`h-0.5 w-8 sm:w-16 ${
                i < idx ? "bg-blue-600" : "bg-gray-200"
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export default function BountyDetailPage() {
  const params = useParams();
  const bountyId = Number(params.id);
  const { isConnected, address, signer } = useWallet();
  const { addToast } = useToasts();
  const [bounty, setBounty] = useState<Bounty | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBounty = async () => {
    const result = await getBounty(bountyId);
    if (result.ok) setBounty(result.data);
    else setError(result.error.humanMessage);
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getBounty(bountyId);
      if (!cancelled) {
        if (result.ok) setBounty(result.data);
        else setError(result.error.humanMessage);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bountyId]);

  if (loading) return <SkeletonDetail />;
  if (error) return <div className="text-center py-16 text-red-600">{error}</div>;
  if (!bounty) return null;

  const isClient = isConnected && address === bounty.client;
  const isFreelancer =
    isConnected && bounty.freelancer && address === bounty.freelancer;

  const handleAction = async (
    action: () => Promise<unknown>,
    label: string,
  ) => {
    const result = await action();
    // @ts-expect-error result type varies
    if (result?.ok) {
      addToast("success", `${label} successful!`);
      fetchBounty();
    } else {
      // @ts-expect-error result type varies
      addToast("error", result?.error?.humanMessage ?? `${label} failed`);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
            {bounty.title}
          </h1>
          <StatusBadge status={bounty.status} />
        </div>
        <p className="text-gray-500 text-sm">
          Created {formatDate(bounty.createdAt)} · Due {formatDate(bounty.deadline)}
        </p>
      </div>

      {/* Amount */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-6">
        <div className="text-3xl font-bold text-gray-900 mb-1">
          {formatAmount(bounty.rewardAmount)} XLM
        </div>
        <p className="text-sm text-gray-500">
          Escrowed in contract · Bounty #{bounty.id}
        </p>
      </div>

      {/* Description */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-6">
        <h2 className="font-semibold text-gray-900 mb-2">Description</h2>
        <p className="text-gray-600 whitespace-pre-wrap">{bounty.description}</p>
      </div>

      {/* Timeline */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-6">
        <h2 className="font-semibold text-gray-900 mb-2">Progress</h2>
        <Timeline status={bounty.status} />
        <div className="flex flex-wrap gap-4 text-sm text-gray-600">
          <div>
            <span className="text-gray-400">Client:</span>{" "}
            <span className="font-mono">{bounty.client.slice(0, 10)}…</span>
          </div>
          {bounty.freelancer && (
            <div>
              <span className="text-gray-400">Freelancer:</span>{" "}
              <span className="font-mono">
                {bounty.freelancer.slice(0, 10)}…
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      {isConnected && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="font-semibold text-gray-900 mb-4">Actions</h2>
          <div className="flex flex-wrap gap-3">
            {/* Client actions */}
            {isClient && bounty.status === "created" && (
              <TxButton
                onClick={() =>
                  handleAction(
                    () => fundBounty({ signTransaction: signer.signTransaction, getAddress: signer.getAddress } as never, bountyId),
                    "Fund bounty",
                  )
                }
              >
                Fund Bounty
              </TxButton>
            )}

            {isClient && bounty.status === "submitted" && (
              <>
                <TxButton
                  onClick={() =>
                    handleAction(
                      () => approveWork({ signTransaction: signer.signTransaction, getAddress: signer.getAddress } as never, bountyId),
                      "Approve work",
                    )
                  }
                >
                  Approve Work
                </TxButton>
                <TxButton
                  variant="secondary"
                  onClick={() =>
                    handleAction(
                      () => cancelBounty({ signTransaction: signer.signTransaction, getAddress: signer.getAddress } as never, bountyId),
                      "Cancel",
                    )
                  }
                >
                  Raise Dispute
                </TxButton>
              </>
            )}

            {isClient &&
              ["created", "funded"].includes(bounty.status) && (
                <TxButton
                  variant="danger"
                  onClick={() =>
                    handleAction(
                      () => cancelBounty({ signTransaction: signer.signTransaction, getAddress: signer.getAddress } as never, bountyId),
                      "Cancel bounty",
                    )
                  }
                >
                  Cancel Bounty
                </TxButton>
              )}

            {/* Freelancer actions */}
            {isFreelancer && bounty.status === "funded" && (
              <TxButton
                onClick={() =>
                  handleAction(
                    () =>
                      submitWork(
                        { signTransaction: signer.signTransaction, getAddress: signer.getAddress } as never,
                        bountyId,
                        "https://example.com/submission",
                      ),
                    "Submit work",
                  )
                }
              >
                Submit Work
              </TxButton>
            )}
          </div>
        </div>
      )}

      {!isConnected && (
        <p className="text-center text-gray-400 text-sm py-8">
          Connect your wallet to interact with this bounty.
        </p>
      )}
    </div>
  );
}
