"use client";

import { type ReactNode, useState } from "react";

interface TxButtonProps {
  children: ReactNode;
  onClick: () => Promise<void>;
  disabled?: boolean;
  variant?: "primary" | "danger" | "secondary";
  className?: string;
}

const VARIANTS = {
  primary: "bg-blue-600 hover:bg-blue-700 text-white",
  danger: "bg-red-600 hover:bg-red-700 text-white",
  secondary: "bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300",
};

/**
 * A button that handles transaction submission with loading state,
 * disabled state, and error feedback via toast.
 */
export function TxButton({
  children,
  onClick,
  disabled = false,
  variant = "primary",
  className = "",
}: TxButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    if (loading || disabled) return;
    setLoading(true);
    try {
      await onClick();
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
    >
      {loading && (
        <svg
          className="animate-spin -ml-1 mr-2 h-4 w-4"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      )}
      {loading ? "Pending…" : children}
    </button>
  );
}
