// ===========================================================================
// Soroban / Stellar Configuration
// ===========================================================================

/**
 * Network configuration. In production, these would come from environment
 * variables. For now, we default to Testnet.
 */
export const NETWORK = {
  /** Soroban RPC endpoint */
  rpcUrl:
    process.env.NEXT_PUBLIC_SOROBAN_RPC_URL ??
    "https://soroban-testnet.stellar.org",
  /** Stellar network passphrase */
  passphrase:
    process.env.NEXT_PUBLIC_STELLAR_NETWORK ??
    "Test SDF Future Network ; October 2022",
  /** Network display name */
  name: process.env.NEXT_PUBLIC_NETWORK_NAME ?? "Testnet",
} as const;

/**
 * Deployed contract addresses. These would be set after `soroban contract deploy`.
 * For now, placeholders are used. In production, load from a deployment manifest.
 */
export const CONTRACTS = {
  bountyEscrow:
    process.env.NEXT_PUBLIC_BOUNTY_ESCROW_CONTRACT ?? "",
  reputationBadge:
    process.env.NEXT_PUBLIC_REPUTATION_BADGE_CONTRACT ?? "",
} as const;

/** Whether the contracts are configured (non-empty addresses). */
export const isConfigured =
  CONTRACTS.bountyEscrow !== "" && CONTRACTS.reputationBadge !== "";
