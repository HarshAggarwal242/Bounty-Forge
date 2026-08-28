import { describe, it, expect } from "vitest";
import { parseContractError } from "@/lib/contracts/errors";

describe("parseContractError", () => {
  it("maps BountyNotFound to human message", () => {
    const result = parseContractError("BountyNotFound");
    expect(result.code).toBe("BountyNotFound");
    expect(result.humanMessage).toContain("does not exist");
  });

  it("maps InsufficientFunds to human message", () => {
    const result = parseContractError("InsufficientFunds");
    expect(result.code).toBe("InsufficientFunds");
    expect(result.humanMessage).toContain("Insufficient token balance");
  });

  it("maps Unauthorized to human message", () => {
    const result = parseContractError("Unauthorized");
    expect(result.code).toBe("Unauthorized");
    expect(result.humanMessage).toContain("not authorized");
  });

  it("detects auth rejection errors", () => {
    const result = parseContractError("auth rejected by user");
    expect(result.code).toBe("AUTH_REJECTED");
    expect(result.humanMessage).toContain("rejected by your wallet");
  });

  it("detects network errors", () => {
    const result = parseContractError("ECONNREFUSED localhost:8080");
    expect(result.code).toBe("NETWORK_ERROR");
    expect(result.humanMessage).toContain("Network error");
  });

  it("returns UNKNOWN for unrecognized errors", () => {
    const result = parseContractError("something completely unknown");
    expect(result.code).toBe("UNKNOWN");
    expect(result.humanMessage).toContain("unexpected error");
  });

  it("handles all bounty-escrow error codes", () => {
    const codes = [
      "AlreadyInitialized",
      "NotAdmin",
      "NotInitialized",
      "BountyNotFound",
      "InvalidStatus",
      "Unauthorized",
      "NotArbitrator",
      "DeadlinePassed",
      "InsufficientFunds",
      "AlreadySubmitted",
      "InvalidShareBps",
      "NoSubmission",
      "NoFreelancer",
    ];

    for (const code of codes) {
      const result = parseContractError(code);
      expect(result.code).toBe(code);
      expect(result.humanMessage.length).toBeGreaterThan(0);
    }
  });
});
