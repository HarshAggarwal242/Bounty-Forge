"use client";

import { useWallet } from "@/hooks";

function truncateAddr(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function WalletButton() {
  const { isConnected, address, connect, disconnect } =
    useWallet();

  if (isConnected && address) {
    return (
      <div className="flex items-center gap-2">
        <span className="px-3 py-1.5 rounded-lg text-sm bg-gray-100 text-gray-700 font-mono">
          {truncateAddr(address)}
        </span>
        <button
          onClick={disconnect}
          className="px-3 py-1.5 rounded-lg text-sm text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={connect}
      className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
    >
      Connect Wallet
    </button>
  );
}
