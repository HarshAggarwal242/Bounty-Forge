# ChainTrust Architecture

Technical deep-dive into the inter-contract communication pattern, event streaming design, and key architectural decisions.

---

## Inter-Contract Communication

### The Pattern

When a bounty is approved, the Bounty Escrow contract calls the Reputation Badge contract to mint a soulbound badge for the freelancer. This is the only cross-contract call in the system.

```
Bounty Escrow ──env.invoke_contract()──► Reputation Badge
     │                                        │
     │  args:                                 │
     │    caller = escrow_address             │
     │    recipient = freelancer_address      │
     │    bounty_id = 42                      │
     │    category = "delivery"               │
     │                                        │
     └────────────────────────────────────────┘
```

### How It Works in Soroban

Soroban contracts communicate via `env.invoke_contract()`. The calling contract:

1. **Loads the target address** from its own instance storage (set during `initialize`)
2. **Builds arguments** as a `Vec<Val>` — Soroban's typed value container
3. **Calls `env.invoke_contract()`** with the target address, function symbol, and arguments
4. **Handles the result** — either the return value or an error

```rust
// From bounty-escrow/src/lib.rs — try_mint_bdg()
fn try_mint_bdg(env: &Env, freelancer: &Address, bounty_id: u64) -> Result<(), Error> {
    let reputation_addr: Address = env
        .storage()
        .instance()
        .get(&StorageKey::ReputationContract)
        .ok_or(Error::NotInitialized)?;

    // Build Vec<Val> matching mint_bdg(caller, recipient, bounty_id, category)
    let mut args: Vec<Val> = Vec::new(env);
    args.push_back(env.current_contract_address().to_val());  // caller = self
    args.push_back(freelancer.to_val());                       // recipient
    args.push_back(<Val as TryFromVal<Env, u64>>::try_from_val(env, &bounty_id)?);
    args.push_back(symbol_short!("delivery").to_val());        // category

    env.invoke_contract::<Val>(&reputation_addr, &symbol_short!("mint_bdg"), args);
    Ok(())
}
```

### Auth Propagation

Soroban uses **transitive auth**. When a user signs a transaction invoking `approve_work`, they authorize the entire call tree — including the cross-contract call to `mint_bdg`.

The key insight: the `caller` argument to `mint_bdg` is the **escrow contract's own address** (`env.current_contract_address()`), not the user's address. The reputation contract checks that `caller` equals the `authorized_caller` stored during initialization. Since the escrow contract was set as the authorized caller, this check passes — all within the scope of the user's single signed transaction.

```
User signs transaction
  └──► approve_work(client, bounty_id)
         ├──► token.transfer(escrow, freelancer, amount)  [SEP-41]
         └──► invoke_contract(reputation_badge, mint_bdg, [escrow_addr, freelancer, ...])
                └──► caller.require_auth()  ◄── resolves to escrow contract,
                     authorized == escrow   │      which is within user's auth scope
```

### Error Propagation Decision

**`approve_work` succeeds even if badge mint fails.**

This is a deliberate design decision. The rationale:

1. **Primary obligation is financial.** The freelancer delivered work and the client received it. The escrow's core job is to release funds. Rolling back a successful payment because of a secondary reputation signal would be worse.

2. **Badge minting is a nice-to-have.** If the reputation contract has a bug or is temporarily unavailable, the escrow should not be blocked.

3. **Event-driven recovery.** We emit a `bdg_fail` event so the frontend can display a warning. A future admin flow could retry the mint.

4. **Complexity budget.** Atomic rollback would require two-phase commit patterns that add significant contract complexity and attack surface for minimal benefit.

The alternative would be:
```rust
// ❌ Rejected approach: atomic rollback
env.invoke_contract(&reputation_addr, &symbol_short!("mint_bdg"), args);
// If this fails, we'd need to reverse the token transfer above
// which requires another cross-contract call and its own failure modes
```

---

## Event Streaming Design

### Problem

The Soroban RPC does not yet support WebSocket-based event streaming. The frontend needs real-time updates when bounties change state or badges are minted.

### Solution: Cursor-Based Polling

We poll the Soroban RPC `getEvents` endpoint at a configurable interval (default 5s) using a cursor-based approach:

```
┌─────────────────────────────────────────────────────────┐
│                    useEventStream hook                    │
│                                                          │
│  1. On mount:                                            │
│     └── getLatestLedger() → set cursor                   │
│                                                          │
│  2. Every 5s:                                            │
│     ├── getEvents({                                      │
│     │     startLedger: cursor + 1,                       │
│     │     filters: [{ contractIds: [contractId] }],     │
│     │     limit: 50                                      │
│     │   })                                               │
│     ├── Deduplicate by event ID (ledger-txHash-idx)     │
│     ├── Parse topic strings → EventType enum            │
│     ├── Append to events[] state                        │
│     └── Update cursor to max ledger seen                │
│                                                          │
│  3. Pages consume:                                       │
│     └── useEffect([latestEvent]) → re-fetch data        │
└─────────────────────────────────────────────────────────┘
```

### Event Types

Each Soroban event has topics (indexed) and a value (non-indexed). We map topic patterns to typed events:

| Raw Topic Pattern | Parsed EventType | emitted by |
|-------------------|-----------------|------------|
| `*created*` | `bounty_created` | `create_bounty` |
| `*funded*` | `bounty_funded` | `fund_bounty` |
| `*submitted*` | `work_submitted` | `submit_work` |
| `*approved*` | `work_approved` | `approve_work` |
| `*dispute*` | `dispute_raised` | `raise_dispute` |
| `*resolved*` | `dispute_resolved` | `resolve_dispute` |
| `*cancelled*` | `bounty_cancelled` | `cancel_bounty` |
| `*badge*` | `badge_minted` | `mint_bdg` (reputation contract) |

### Deduplication

Each event gets a unique ID: `{ledger}-{txHash}-{transactionIndex}-{operationIndex}`. We maintain a `Set<string>` of seen IDs to prevent duplicate processing across poll intervals.

### Why Not WebSocket?

Soroban RPC plans WebSocket support but it's not yet available. The polling approach:
- Is production-ready today
- Works with any Soroban RPC version
- Has minimal overhead (50-event batches, cursor-based)
- Gracefully handles RPC downtime (catches and logs errors)

When WebSocket support lands, the `useEventStream` hook can be swapped to a push-based implementation without changing any consuming components.

---

## Storage Design

### Reputation Badge Contract

```
instance storage:
  Initialized: bool
  Admin: Address
  AuthorizedCaller: Address
  GBCNT: u64                    (global badge counter)

persistent storage:
  Badges(Address): Vec<Badge>   (per-recipient badge list)
  BadgeCount(Address): u32      (per-recipient O(1) count)
```

### Bounty Escrow Contract

```
instance storage:
  Initialized: bool
  Admin: Address
  Arbitrator: Address
  ReputationContract: Address
  BountyCounter: u64            (global bounty counter)

persistent storage:
  Bounty(u64): Bounty           (per-bounty data)
  AllBountyIds: Vec<u64>        (iteration index)
```

**Key design choice:** Badge and bounty data uses `persistent` storage (survives across ledger closes), while configuration uses `instance` storage (lightweight, fits in contract instance).

---

## Token Integration

The Bounty Escrow contract uses SEP-41 (Stellar Asset Contract) for token transfers. We define a minimal client interface:

```rust
mod token {
    #[contractclient(name = "TokenClient")]
    pub trait Interface {
        fn transfer(env: Env, from: Address, to: Address, amount: i128) -> TransferResult;
    }
}
```

This works with any SEP-41 compliant token on Stellar. The token address is stored per-bounty, allowing different bounties to use different tokens.

### Auth Flow for Token Transfers

```
client signs transaction
  └──► fund_bounty(client, bounty_id)
         └──► token.transfer(client, escrow_contract, amount)
                └──► from.require_auth()  ◄── resolves to client
                                            (transitive auth from outer call)
```

---

## Frontend Architecture

### Data Flow

```
Freighter SDK ──► useWallet() ──► WalletProvider context
                                        │
                                  ┌─────┴─────┐
                                  │ address   │
                                  │ network   │
                                  └─────┬─────┘
                                        │
                                  ┌─────┴─────┐
                                  │ Contract  │
                                  │ Layer     │
                                  │ (typed    │
                                  │  wrappers)│
                                  └─────┬─────┘
                                        │
                              ┌─────────┴─────────┐
                              │                   │
                        Write calls          Read calls
                        (sign + submit)      (simulate)
                              │                   │
                        ┌─────┴─────┐     ┌──────┴──────┐
                        │ TxButton  │     │ Page state  │
                        │ loading/  │     │ data fetch  │
                        │ error     │     │ + streaming │
                        └───────────┘     └─────────────┘
```

### Contract Error Handling

All contract interactions return `ContractResult<T>`:

```typescript
type ContractResult<T> =
  | { ok: true; data: T; txHash?: string }
  | { ok: false; error: ContractError };

interface ContractError {
  code: string;        // e.g. "BountyNotFound"
  message: string;     // raw error string
  humanMessage: string; // user-friendly message
}
```

The `parseContractError()` function maps all 13 contract error codes + auth/network/simulation errors to human-readable messages. Every `TxButton` shows toast notifications on success/failure.
