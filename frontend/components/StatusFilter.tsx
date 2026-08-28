"use client";

import type { BountyStatus, FilterState } from "@/types";

const TABS: { label: string; value: FilterState["status"] }[] = [
  { label: "All", value: "all" },
  { label: "Open", value: "created" },
  { label: "Funded", value: "funded" },
  { label: "Submitted", value: "submitted" },
  { label: "Disputed", value: "disputed" },
  { label: "Approved", value: "approved" },
];

export function StatusFilter({
  current,
  onChange,
}: {
  current: FilterState["status"];
  onChange: (status: FilterState["status"]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {TABS.map((tab) => (
        <button
          key={tab.value}
          onClick={() => onChange(tab.value)}
          className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
            current === tab.value
              ? "bg-blue-600 text-white"
              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
