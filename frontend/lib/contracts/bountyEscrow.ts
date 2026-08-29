import {
  Contract,
  TransactionBuilder,
  Account,
  Address,
  nativeToScVal,
  scValToNative,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { getSorobanClient } from "./stellar";
import { CONTRACTS, NETWORK } from "./config";
import { parseContractError } from "./errors";
import type { Bounty, BountyStatus, ContractResult } from "@/types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mapStatus(raw: string): BountyStatus {
  const map: Record<string, BountyStatus> = {
    Created: "created",
    Funded: "funded",
    Submitted: "submitted",
    Approved: "approved",
    Disputed: "disputed",
    Resolved: "resolved",
    Cancelled: "cancelled",
  };
  return map[raw] ?? "created";
}

async function waitForTx(hash: string, maxAttempts = 30): Promise<void> {
  const server = getSorobanClient();
  for (let i = 0; i < maxAttempts; i++) {
    const result = await server.getTransaction(hash);
    if (result.status === "SUCCESS" || result.status === "FAILED") return;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/** Convert a raw JS value to an ScVal using the SDK's nativeToScVal. */
function toScVal(val: unknown): xdr.ScVal {
  if (val === null || val === undefined) return nativeToScVal(null);
  if (val instanceof Address) return val.toScVal();
  if (typeof val === "string") return nativeToScVal(val, { type: "string" });
  if (typeof val === "number") return nativeToScVal(val, { type: "u64" });
  if (typeof val === "bigint") return nativeToScVal(val, { type: "i128" });
  return nativeToScVal(val);
}

type Wallet = {
  signTransaction: (
    txn: string,
    opts?: { networkPassphrase?: string; address?: string },
  ) => Promise<{ signedTxXdr: string; signerAddress: string; error?: unknown }>;
  getAddress: () => Promise<{ address: string }>;
};

async function executeTx(
  wallet: Wallet,
  contractId: string,
  method: string,
  rawArgs: unknown[],
): Promise<ContractResult<string>> {
  try {
    const server = getSorobanClient();
    const contract = new Contract(contractId);
    const { address: addr } = await wallet.getAddress();
    const caller = new Address(addr);

    const account = await server.getAccount(addr);
    const tx = new TransactionBuilder(account, {
      fee: "100000",
      networkPassphrase: NETWORK.passphrase,
    })
      // Every state-changing escrow method takes the signing account as its
      // first contract argument (client, freelancer, caller, or arbitrator).
      .addOperation(contract.call(method, caller.toScVal(), ...rawArgs.map(toScVal)))
      .setTimeout(300)
      .build();

    const simResult = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(simResult)) {
      return { ok: false, error: parseContractError(simResult.error) };
    }

    // Simulation supplies the Soroban resource fee, footprint, and auth
    // entries. The original transaction cannot be submitted as-is.
    const assembledTx = rpc.assembleTransaction(tx, simResult).build();
    const signed = await wallet.signTransaction(assembledTx.toXDR(), {
      networkPassphrase: NETWORK.passphrase,
      address: addr,
    });
    if (signed.error || !signed.signedTxXdr) {
      return { ok: false, error: parseContractError(signed.error ?? "Wallet did not return a signed transaction") };
    }

    const result = await server.sendTransaction(
      TransactionBuilder.fromXDR(signed.signedTxXdr, NETWORK.passphrase),
    );

    if ("error" in result) {
      return { ok: false, error: parseContractError(result.error) };
    }

    await waitForTx(result.hash);
    return { ok: true, data: result.hash, txHash: result.hash };
  } catch (err) {
    return { ok: false, error: parseContractError(err) };
  }
}

async function readContract(
  contractId: string,
  method: string,
  rawArgs: unknown[],
) {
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

// ===========================================================================
// Bounty Escrow Contract Functions
// ===========================================================================

export async function createBounty(
  wallet: Wallet,
  params: {
    title: string;
    description: string;
    rewardAmount: bigint;
    token: string;
    deadline: number;
  },
): Promise<ContractResult<number>> {
  const result = await executeTx(wallet, CONTRACTS.bountyEscrow, "create_bounty", [
    params.title,
    params.description,
    params.rewardAmount,
    new Address(params.token),
    params.deadline,
  ]);
  if (!result.ok) return result;
  return { ok: true, data: 0, txHash: result.txHash };
}

export async function fundBounty(
  wallet: Wallet,
  bountyId: number,
): Promise<ContractResult<void>> {
  const result = await executeTx(wallet, CONTRACTS.bountyEscrow, "fund_bounty", [bountyId]);
  if (!result.ok) return result;
  return { ok: true, data: undefined, txHash: result.txHash };
}

export async function submitWork(
  wallet: Wallet,
  bountyId: number,
  submissionUri: string,
): Promise<ContractResult<void>> {
  const result = await executeTx(wallet, CONTRACTS.bountyEscrow, "submit_work", [
    bountyId,
    submissionUri,
  ]);
  if (!result.ok) return result;
  return { ok: true, data: undefined, txHash: result.txHash };
}

export async function approveWork(
  wallet: Wallet,
  bountyId: number,
): Promise<ContractResult<void>> {
  const result = await executeTx(wallet, CONTRACTS.bountyEscrow, "approve_work", [bountyId]);
  if (!result.ok) return result;
  return { ok: true, data: undefined, txHash: result.txHash };
}

export async function raiseDispute(
  wallet: Wallet,
  bountyId: number,
  reason: string,
): Promise<ContractResult<void>> {
  const result = await executeTx(wallet, CONTRACTS.bountyEscrow, "raise_dispute", [
    bountyId,
    reason,
  ]);
  if (!result.ok) return result;
  return { ok: true, data: undefined, txHash: result.txHash };
}

export async function cancelBounty(
  wallet: Wallet,
  bountyId: number,
): Promise<ContractResult<void>> {
  const result = await executeTx(wallet, CONTRACTS.bountyEscrow, "cancel_bounty", [bountyId]);
  if (!result.ok) return result;
  return { ok: true, data: undefined, txHash: result.txHash };
}

export async function resolveDispute(
  wallet: Wallet,
  bountyId: number,
  freelancerShareBps: number,
): Promise<ContractResult<void>> {
  const result = await executeTx(wallet, CONTRACTS.bountyEscrow, "resolve_dispute", [
    bountyId,
    freelancerShareBps,
  ]);
  if (!result.ok) return result;
  return { ok: true, data: undefined, txHash: result.txHash };
}

export async function getBounty(bountyId: number): Promise<ContractResult<Bounty>> {
  try {
    const retval = await readContract(CONTRACTS.bountyEscrow, "get_bounty", [bountyId]);
    const raw = scValToNative(retval) as Record<string, unknown>;
    return {
      ok: true,
      data: {
        id: bountyId,
        client: String(raw.client ?? ""),
        freelancer: raw.freelancer ? String(raw.freelancer) : null,
        title: String(raw.title ?? ""),
        description: String(raw.description ?? ""),
        rewardAmount: String(raw.reward_amount ?? "0"),
        token: String(raw.token ?? ""),
        status: mapStatus(String(raw.status ?? "Created")),
        submissionUri: raw.submission_uri ? String(raw.submission_uri) : null,
        deadline: Number(raw.deadline ?? 0),
        createdAt: Number(raw.created_at ?? 0),
      },
    };
  } catch (err) {
    return { ok: false, error: parseContractError(err) };
  }
}

export async function listBounties(
  statusFilter?: BountyStatus,
): Promise<ContractResult<Bounty[]>> {
  try {
    const retval = await readContract(CONTRACTS.bountyEscrow, "list_bounties", [
      statusFilter
        ? statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)
        : null,
    ]);
    const rawBounties = scValToNative(retval) as Array<Record<string, unknown>>;
    const bounties: Bounty[] = rawBounties.map((raw) => ({
      id: Number(raw.id ?? 0),
      client: String(raw.client ?? ""),
      freelancer: raw.freelancer ? String(raw.freelancer) : null,
      title: String(raw.title ?? ""),
      description: String(raw.description ?? ""),
      rewardAmount: String(raw.reward_amount ?? "0"),
      token: String(raw.token ?? ""),
      status: mapStatus(String(raw.status ?? "Created")),
      submissionUri: raw.submission_uri ? String(raw.submission_uri) : null,
      deadline: Number(raw.deadline ?? 0),
      createdAt: Number(raw.created_at ?? 0),
    }));
    return { ok: true, data: bounties };
  } catch (err) {
    return { ok: false, error: parseContractError(err) };
  }
}
