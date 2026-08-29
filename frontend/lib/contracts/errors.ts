import type { ContractError } from "@/types";

/**
 * Maps Soroban contract error codes (from our Error enums) to
 * human-readable messages. Covers both bounty-escrow and
 * reputation-badge contract errors.
 */
const ERROR_MAP: Record<string, string> = {
  // Bounty Escrow errors (1–13)
  AlreadyInitialized: "This contract has already been initialized.",
  NotAdmin: "You are not the admin for this contract.",
  NotInitialized: "Contract is not initialized yet.",
  BountyNotFound: "This bounty does not exist.",
  InvalidStatus: "This action cannot be performed in the current status.",
  Unauthorized: "You are not authorized to perform this action.",
  NotArbitrator: "Only the arbitrator can resolve disputes.",
  DeadlinePassed: "This bounty's deadline has already passed.",
  InsufficientFunds: "Insufficient token balance for this transaction.",
  AlreadySubmitted: "Work has already been submitted for this bounty.",
  InvalidShareBps: "Invalid split percentage (must be 0–10000).",
  NoSubmission: "No work has been submitted yet.",
  NoFreelancer: "No freelancer has been assigned to this bounty.",
};

/**
 * Parse a Soroban simulation/contract error into a typed ContractError.
 *
 * This handles both contract-level errors (our Error enum) and
 * transport-level errors (network, auth rejection, simulation failure).
 */
export function parseContractError(err: unknown): ContractError {
  const raw = errorText(err);

  // Check for contract error codes first.
  for (const [code, message] of Object.entries(ERROR_MAP)) {
    if (raw.includes(code)) {
      return { code, message, humanMessage: message };
    }
  }

  // Auth rejection (user clicked "Reject" in wallet).
  if (raw.includes("auth") || raw.includes("rejected") || raw.includes("Cancelled")) {
    return {
      code: "AUTH_REJECTED",
      message: raw,
      humanMessage: "Transaction was rejected by your wallet. Please try again.",
    };
  }

  // Network / RPC errors.
  if (raw.includes("fetch") || raw.includes("network") || raw.includes("ECONNREFUSED")) {
    return {
      code: "NETWORK_ERROR",
      message: raw,
      humanMessage: "Network error. Please check your connection and try again.",
    };
  }

  // Simulation failure (e.g., contract error during simulation).
  if (raw.includes("simulation") || raw.includes("invoke")) {
    return {
      code: "SIMULATION_FAILED",
      message: raw,
      humanMessage: "Transaction simulation failed. The contract rejected this action.",
    };
  }

  // Default fallback.
  return {
    code: "UNKNOWN",
    message: raw,
    humanMessage: "An unexpected error occurred. Please try again.",
  };
}

/** Preserve useful details returned by Freighter and the Soroban RPC. */
function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const message = "message" in err && typeof err.message === "string"
      ? err.message
      : undefined;
    if (message) return message;
    try {
      return JSON.stringify(err);
    } catch {
      return "Unknown structured error";
    }
  }
  return String(err);
}
