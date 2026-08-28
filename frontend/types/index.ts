// ===========================================================================
// Contract Types (mirror on-chain structs)
// ===========================================================================

export type BountyStatus =
  | "created"
  | "funded"
  | "submitted"
  | "approved"
  | "disputed"
  | "resolved"
  | "cancelled";

export interface Bounty {
  id: number;
  client: string;
  freelancer: string | null;
  title: string;
  description: string;
  rewardAmount: string; // i128 as string to avoid precision loss
  token: string;
  status: BountyStatus;
  submissionUri: string | null;
  deadline: number;
  createdAt: number;
}

export interface Badge {
  id: number;
  recipient: string;
  bountyId: number;
  category: string;
  issuedAt: number;
}

// ===========================================================================
// Event Types (from Soroban event streaming)
// ===========================================================================

export type EventType =
  | "bounty_created"
  | "bounty_funded"
  | "work_submitted"
  | "work_approved"
  | "dispute_raised"
  | "dispute_resolved"
  | "bounty_cancelled"
  | "badge_minted";

export interface ChainEvent {
  id: string;
  type: EventType;
  bountyId: number;
  timestamp: number;
  data: Record<string, string>;
}

// ===========================================================================
// Wallet Types
// ===========================================================================

export interface WalletState {
  isConnected: boolean;
  address: string;
  network: string;
  isFreighterInstalled: boolean;
}

// ===========================================================================
// Contract Result Types
// ===========================================================================

export type ContractResult<T> =
  | { ok: true; data: T; txHash?: string }
  | { ok: false; error: ContractError };

export interface ContractError {
  code: string;
  message: string;
  humanMessage: string; // User-friendly error description
}

// ===========================================================================
// UI Types
// ===========================================================================

export type ViewMode = "client" | "freelancer";

export interface FilterState {
  status: BountyStatus | "all";
  search: string;
}
