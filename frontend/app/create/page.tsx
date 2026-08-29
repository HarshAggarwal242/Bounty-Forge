"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TxButton } from "@/components";
import { useWallet, useToasts } from "@/hooks";
import { createBounty } from "@/lib/contracts/bountyEscrow";
import { CONTRACTS } from "@/lib/contracts/config";

export default function CreateBountyPage() {
  const router = useRouter();
  const { isConnected, signer } = useWallet();
  const { addToast } = useToasts();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [reward, setReward] = useState("");
  const [deadline, setDeadline] = useState("");

  const handleSubmit = async () => {
    if (!title || !description || !reward || !deadline) {
      addToast("error", "Please fill in all fields.");
      return;
    }

    const rewardXlm = Number(reward);
    if (!Number.isFinite(rewardXlm) || rewardXlm <= 0) {
      addToast("error", "Enter a reward greater than zero.");
      return;
    }

    const deadlineTs = Math.floor(new Date(deadline).getTime() / 1000);
    if (!Number.isFinite(deadlineTs) || deadlineTs <= Math.floor(Date.now() / 1000)) {
      addToast("error", "Choose a deadline in the future.");
      return;
    }
    const rewardAmount = BigInt(Math.floor(rewardXlm * 10_000_000));

    const result = await createBounty(
      { signTransaction: signer.signTransaction, getAddress: signer.getAddress } as never,
      {
        title,
        description,
        rewardAmount,
        token: CONTRACTS.reputationBadge, // placeholder — would be a real token
        deadline: deadlineTs,
      },
    );

    if (result.ok) {
      addToast("success", "Bounty created!");
      router.push("/board");
    } else {
      addToast("error", result.error.humanMessage);
    }
  };

  if (!isConnected) {
    return (
      <div className="text-center py-16 text-gray-500">
        <p className="text-lg mb-2">Connect your wallet to create a bounty</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Create Bounty</h1>

      <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5">
        {/* Title */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Build a landing page"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the work required, deliverables, and any specific requirements..."
            rows={5}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
          />
        </div>

        {/* Reward */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Reward (XLM)
          </label>
          <input
            type="number"
            value={reward}
            onChange={(e) => setReward(e.target.value)}
            placeholder="1000"
            min="1"
            step="1"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>

        {/* Deadline */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Deadline
          </label>
          <input
            type="datetime-local"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>

        {/* Submit */}
        <TxButton onClick={handleSubmit} className="w-full">
          Create Bounty
        </TxButton>
      </div>
    </div>
  );
}
