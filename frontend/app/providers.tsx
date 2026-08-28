"use client";

import type { ReactNode } from "react";
import { WalletProvider } from "@/hooks/useWallet";
import { ToastProvider } from "@/hooks/useToasts";
import { Navbar } from "@/components/Navbar";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <WalletProvider>
      <ToastProvider>
        <Navbar />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-8">
          {children}
        </main>
      </ToastProvider>
    </WalletProvider>
  );
}
