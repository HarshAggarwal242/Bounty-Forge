"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import * as Freighter from "@stellar/freighter-api";
import { NETWORK } from "@/lib/contracts/config";

interface WalletState {
  isConnected: boolean;
  address: string;
  network: string;
}

interface WalletCtx extends WalletState {
  connect: () => Promise<void>;
  disconnect: () => void;
  signer: typeof Freighter;
}

const Ctx = createContext<WalletCtx | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WalletState>({
    isConnected: false,
    address: "",
    network: "",
  });

  useEffect(() => {
    (async () => {
      try {
        const connected = await Freighter.isConnected();
        if (connected.isConnected) {
          const { address } = await Freighter.getAddress();
          const { networkPassphrase } = await Freighter.getNetwork();
          setState({ isConnected: true, address, network: networkPassphrase });
        }
      } catch {
        // Freighter not available.
      }
    })();
  }, []);

  const connect = useCallback(async () => {
    try {
      const { address } = await Freighter.requestAccess();
      const { networkPassphrase } = await Freighter.getNetwork();
      setState({ isConnected: true, address, network: networkPassphrase });
    } catch (err) {
      console.error("Freighter connect failed:", err);
    }
  }, []);

  const disconnect = useCallback(() => {
    setState({ isConnected: false, address: "", network: "" });
  }, []);

  const isWrongNetwork = state.isConnected && state.network !== NETWORK.passphrase;

  return (
    <Ctx.Provider
      value={{ ...state, connect, disconnect, signer: Freighter }}
    >
      {children}
      {isWrongNetwork && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-amber-500 text-white text-center text-sm py-2 px-4">
          ⚠️ Wrong network — please switch to <strong>{NETWORK.name}</strong> in Freighter.
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useWallet(): WalletCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useWallet must be used inside <WalletProvider>");
  return ctx;
}
