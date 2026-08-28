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

/**
 * Normalize Freighter's network identifier for comparison.
 * Freighter may return the network name as "TESTNET", "testnet",
 * or the full passphrase. We compare both the short name AND the
 * passphrase (trimmed) against our config to be resilient.
 */
function isNetworkMatch(freighterNetwork: string, freighterPassphrase: string): boolean {
  const shortName = freighterNetwork.trim().toLowerCase();
  const configPassphrase = NETWORK.passphrase.trim();
  const freighterPass = freighterPassphrase.trim();

  // Check short name ("testnet" matches "Testnet")
  if (shortName === "testnet" && NETWORK.name.trim().toLowerCase() === "testnet") {
    return true;
  }
  // Check full passphrase
  if (freighterPass && configPassphrase && freighterPass === configPassphrase) {
    return true;
  }
  // Fallback: check if "testnet" appears in the passphrase
  if (freighterPass.toLowerCase().includes("testnet") && configPassphrase.toLowerCase().includes("testnet")) {
    return true;
  }
  return false;
}

interface WalletState {
  isConnected: boolean;
  address: string;
  network: string;          // short name from Freighter ("TESTNET", "PUBLIC", etc.)
  networkPassphrase: string; // full passphrase for RPC calls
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
    networkPassphrase: "",
  });

  useEffect(() => {
    (async () => {
      try {
        const connected = await Freighter.isConnected();
        if (connected.isConnected) {
          const { address } = await Freighter.getAddress();
          const freighterNet = await Freighter.getNetwork();
          setState({
            isConnected: true,
            address,
            network: freighterNet.network,
            networkPassphrase: freighterNet.networkPassphrase,
          });
        }
      } catch {
        // Freighter not available.
      }
    })();
  }, []);

  const connect = useCallback(async () => {
    try {
      const { address } = await Freighter.requestAccess();
      const freighterNet = await Freighter.getNetwork();
      setState({
        isConnected: true,
        address,
        network: freighterNet.network,
        networkPassphrase: freighterNet.networkPassphrase,
      });
    } catch (err) {
      console.error("Freighter connect failed:", err);
    }
  }, []);

  const disconnect = useCallback(() => {
    setState({ isConnected: false, address: "", network: "", networkPassphrase: "" });
  }, []);

  const isWrongNetwork =
    state.isConnected && !isNetworkMatch(state.network, state.networkPassphrase);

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
