import { rpc } from "@stellar/stellar-sdk";
import { NETWORK } from "./config";

let _client: rpc.Server | null = null;

/**
 * Get (or create) the Soroban RPC client singleton.
 *
 * This is a thin wrapper around rpc.Server that centralizes
 * the network configuration. All contract interaction functions
 * import this rather than creating their own client.
 */
export function getSorobanClient(): rpc.Server {
  if (!_client) {
    _client = new rpc.Server(NETWORK.rpcUrl);
  }
  return _client;
}
