import { Contract, TransactionBuilder, Account, Address, nativeToScVal, scValToNative, rpc, xdr } from "@stellar/stellar-sdk";
import { getSorobanClient } from "./stellar";
import { CONTRACTS, NETWORK } from "./config";
import { parseContractError } from "./errors";
import type { Badge, ContractResult } from "@/types";

function toScVal(val: unknown): xdr.ScVal {
  if (val === null || val === undefined) return nativeToScVal(null);
  if (val instanceof Address) return val.toScVal();
  if (typeof val === "string") return nativeToScVal(val, { type: "string" });
  if (typeof val === "number") return nativeToScVal(val, { type: "u64" });
  if (typeof val === "bigint") return nativeToScVal(val, { type: "i128" });
  return nativeToScVal(val);
}

async function readContract(
  contractId: string,
  method: string,
  rawArgs: unknown[],
): Promise<xdr.ScVal> {
  const server = getSorobanClient();
  const contract = new Contract(contractId);
  const dummyAccount = new Account(
    "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
    "0",
  );
  const tx = new TransactionBuilder(dummyAccount, {
    fee: "0",
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(contract.call(method, ...rawArgs.map(toScVal)))
    .setTimeout(0)
    .build();

  const result = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(result)) {
    throw new Error(result.error);
  }
  if ("result" in result && result.result?.retval) {
    return result.result.retval;
  }
  throw new Error("No result from simulation");
}

export async function getBadges(address: string): Promise<ContractResult<Badge[]>> {
  try {
    const retval = await readContract(CONTRACTS.reputationBadge, "get_badges", [
      new Address(address),
    ]);
    const rawBadges = scValToNative(retval) as Array<Record<string, unknown>>;
    const badges: Badge[] = rawBadges.map((raw) => ({
      id: Number(raw.id ?? 0),
      recipient: String(raw.recipient ?? ""),
      bountyId: Number(raw.bounty_id ?? 0),
      category: String(raw.category ?? ""),
      issuedAt: Number(raw.issued_at ?? 0),
    }));
    return { ok: true, data: badges };
  } catch (err) {
    return { ok: false, error: parseContractError(err) };
  }
}

export async function badgeCount(address: string): Promise<ContractResult<number>> {
  try {
    const retval = await readContract(CONTRACTS.reputationBadge, "badge_count", [
      new Address(address),
    ]);
    const count = scValToNative(retval) as number;
    return { ok: true, data: count };
  } catch (err) {
    return { ok: false, error: parseContractError(err) };
  }
}
