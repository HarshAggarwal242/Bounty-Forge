// Reputation Badge types
// Will be populated in Phase 3-4

export interface Badge {
  id: string;
  issuer: string;
  recipient: string;
  badgeType: string;
  issuedAt: number;
  revoked: boolean;
}

export interface ReputationSummary {
  address: string;
  totalBadges: number;
  badgesByType: Record<string, number>;
}

// Bounty Escrow types
// Will be populated in Phase 3-4

export type BountyStatus = 
  | "open"
  | "accepted"
  | "submitted"
  | "approved"
  | "disputed"
  | "resolved"
  | "expired";

export interface Bounty {
  id: string;
  creator: string;
  contractor?: string;
  amount: string; // Stellar asset amount
  description: string;
  deadline: number;
  status: BountyStatus;
  createdAt: number;
}
