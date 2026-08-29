# ⛓️ ChainTrust

CI/CD Batch passing - [![Frontend CI](https://github.com/HarshAggarwal242/Bounty-Forge/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/HarshAggarwal242/Bounty-Forge/actions/workflows/frontend-ci.yml)

> On-chain escrow and soulbound reputation protocol built on Stellar/Soroban.

[![Contracts CI](https://github.com/YOUR_ORG/chaintrust/actions/workflows/contracts-ci.yml/badge.svg)](https://github.com/YOUR_ORG/chaintrust/actions/workflows/contracts-ci.yml)
[![Frontend CI](https://github.com/YOUR_ORG/chaintrust/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/YOUR_ORG/chaintrust/actions/workflows/frontend-ci.yml)

**Live Demo:** [chaintrust.vercel.app](https://chaintrust.vercel.app) · **Demo Video:** [Watch on YouTube](https://youtube.com/watch?v=DEMO_VIDEO_ID)

---

## Table of Contents

- [Problem](#problem)
- [Solution](#solution)
- [Architecture](#architecture)
- [Why Soulbound Badges?](#why-soulbound-badges)
- [Contract Reference](#contract-reference)
- [Local Development](#local-development)
- [Testing](#testing)
- [Deployment](#deployment)
- [Sample Transaction](#sample-transaction)
- [Screenshots](#screenshots)
- [Future Improvements](#future-improvements)
- [License](#license)

---

## Problem

Online marketplaces and freelance platforms rely on centralized intermediaries to handle escrow payments and build trust. This creates critical issues:

| Problem | Impact |
|---------|--------|
| **High fees** | Platforms take 5–20% cuts for mediating trust |
| **Censorship & lock-in** | Operators can freeze funds, ban users, or change terms unilaterally |
| **Opaque reputation** | A seller's track record on one platform doesn't transfer to another |
| **Slow settlements** | Cross-border payments take days with heavy FX fees |

---

## Solution

**ChainTrust** moves escrow and reputation on-chain using Soroban smart contracts on Stellar. Anyone can deploy bounties, accept work, and earn verifiable, portable reputation — all without a middleman.

**Key features:**

- 🔒 **Trustless Escrow** — Funds locked in a Soroban contract. Released only when work is approved.
- 🏆 **Soulbound Badges** — Non-transferable reputation badges earned by completing bounties. Portable across the ecosystem.
- ⚡ **Instant Settlement** — Built on Stellar: sub-second finality, near-zero fees.
- ⚖️ **On-chain Disputes** — Arbitrated resolution with basis-point fund splits.
- 📡 **Live Updates** — Real-time event streaming keeps the UI in sync without manual refresh.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Frontend (Next.js 16)                     │
│                                                             │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐  │
│  │  Wallet   │ │  Bounty  │ │ Create   │ │  Badge       │  │
│  │  (Free-   │ │  Board   │ │ Bounty   │ │  Profile     │  │
│  │  rider)   │ │  + Filter│ │  Form    │ │  (Reputation)│  │
│  └─────┬─────┘ └────┬─────┘ └────┬─────┘ └──────┬───────┘  │
│        │             │            │               │          │
│        └─────────────┴────────────┴───────────────┘          │
│                          │                                   │
│              ┌───────────┴───────────┐                       │
│              │   Contract Layer      │                       │
│              │   (/lib/contracts)    │                       │
│              │   typed wrappers      │                       │
│              └───────────┬───────────┘                       │
│                          │                                   │
│              ┌───────────┴───────────┐                       │
│              │   Event Stream        │                       │
│              │   (polling getEvents) │                       │
│              └───────────┬───────────┘                       │
└──────────────────────────┼──────────────────────────────────┘
                           │
              ┌────────────┴────────────┐
              │   Stellar / Soroban     │
              │   RPC + Network         │
              │                         │
   ┌──────────┴──────────┐  ┌──────────┴──────────┐
   │  Bounty Escrow      │  │  Reputation Badge   │
   │  Contract           │  │  Contract           │
   │  (17.9 KB wasm)     │  │  (7.5 KB wasm)      │
   │                     │  │  (Soulbound)        │
   │  • create_bounty    │  │  • mint_bdg         │
   │  • fund_bounty      │  │  • get_badges       │
   │  • submit_work      │  │  • badge_count      │
   │  • approve_work ────┼──┼──► (cross-contract) │
   │  • raise_dispute    │  │                     │
   │  • resolve_dispute  │  │  ✗ No transfer      │
   │  • cancel_bounty    │  │  ✗ No burn          │
   └─────────────────────┘  └─────────────────────┘
```

### Event Flow

```
Soroban RPC ──getEvents(poll 5s)──► useEventStream hook
                                        │
                                   ┌────┴────┐
                                   │ dedup   │
                                   │ by ID   │
                                   │ parse   │
                                   │ type    │
                                   └────┬────┘
                                        │ events[]
                                        ▼
                                   Re-fetch bounties/badges
                                   UI updates automatically
```

---

## Why Soulbound Badges?

Reputation badges are **non-transferable by design**. This is a deliberate architectural choice with three motivations:

### 1. Anti-Sybil
If badges could be transferred, users could buy reputation from high-trust accounts. Soulbound tokens eliminate this attack vector — reputation must be earned, not purchased.

### 2. Accountability
Reputation follows the actor, not a fungible token. A developer who delivers quality work builds a track record that can't be delegated, sold, or stolen.

### 3. Smaller Attack Surface
No transfer or burn logic means fewer code paths, fewer edge cases, and a smaller attack surface. The contract is simpler to audit and reason about.

**Implementation note:** The `ReputationBadgeContract` intentionally exposes no `transfer` or `burn` functions. The generated contract client in the frontend test suite verifies this at compile time — if someone adds these functions, the tests won't compile, serving as an architectural guard rail.

---

## Contract Reference

### Reputation Badge Contract

| Function | Parameters | Auth | Description |
|----------|-----------|------|-------------|
| `initialize` | `admin: Address` | — | Set admin. Called once. |
| `set_authorized_caller` | `admin: Address, escrow: Address` | Admin | Authorize escrow contract as badge minter |
| `mint_bdg` | `caller: Address, recipient: Address, bounty_id: u64, category: Symbol` | Authorized caller | Mint a soulbound badge |
| `get_badges` | `recipient: Address` | — | Get all badges for an address |
| `badge_count` | `recipient: Address` | — | O(1) badge count |

**Events:** `badge_minted` — topic: recipient, data: badge details

**Errors:** `AlreadyInitialized`, `NotAdmin`, `NotAuthorizedCaller`, `NotInitialized`

### Bounty Escrow Contract

| Function | Parameters | Auth | Description |
|----------|-----------|------|-------------|
| `initialize` | `admin, reputation_contract, arbitrator` | — | One-time setup |
| `create_bounty` | `client, title, description, reward_amount, token, deadline` | Client | Create a new bounty |
| `fund_bounty` | `client, bounty_id` | Client | Transfer tokens into escrow |
| `submit_work` | `freelancer, bounty_id, submission_uri` | Freelancer | Submit work proof |
| `approve_work` | `client, bounty_id` | Client | Release funds + cross-contract badge mint |
| `raise_dispute` | `caller, bounty_id, reason` | Client/Freelancer | Initiate dispute |
| `resolve_dispute` | `arbitrator, bounty_id, freelancer_share_bps` | Arbitrator | Split funds by basis points |
| `cancel_bounty` | `client, bounty_id` | Client | Cancel (refunds if funded) |
| `get_bounty` | `bounty_id: u64` | — | Fetch single bounty |
| `list_bounties` | `status_filter: Option<BountyStatus>` | — | List bounties by status |

**Events:** `created`, `funded`, `submitted`, `approved`, `dispute`, `resolved`, `cancelled`, `bdg_fail`

**Errors:** 13 error codes covering auth, status, funds, and deadline conditions.

**Cross-contract call:** `approve_work` invokes `reputation_badge.mint_bdg()` via `env.invoke_contract()`. Badge mint failure is **best-effort** — the fund transfer succeeds regardless (see [ARCHITECTURE.md](docs/ARCHITECTURE.md) for rationale).

---

## Local Development

### Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Rust | 1.80+ | [rustup.rs](https://rustup.rs) |
| soroban-cli | latest | `cargo install --locked soroban-cli` |
| Node.js | 20+ | [nodejs.org](https://nodejs.org) |
| pnpm | 9+ | `npm install -g pnpm` |

### Quick Start

```bash
# Clone
git clone https://github.com/YOUR_ORG/chaintrust.git
cd chaintrust

# Build contracts
cargo build --target wasm32-unknown-unknown --release

# Run contract tests
cargo test

# Install frontend deps
cd frontend && pnpm install

# Run frontend dev server
pnpm dev
```

### Frontend Dev Server

```bash
cd frontend
cp .env.example .env.local   # Fill in contract IDs after deployment
pnpm dev                      # http://localhost:3000
```

---

## Testing

### Contract Tests

```bash
cargo test                    # Run all contract tests
cargo test -p reputation-badge  # Reputation badge only
cargo test -p bounty-escrow     # Bounty escrow only
```

| Suite | Tests | Coverage |
|-------|-------|----------|
| **Reputation Badge** | 8 | Initialize, mint, auth, soulbound invariant, multi-recipient |
| **Bounty Escrow** | 9 | Full lifecycle, auth guards, dispute/split, cancel/refund, listing |
| **Integration** | 1 | Cross-contract: create→fund→submit→approve→badge minted |

### Frontend Tests

```bash
cd frontend && pnpm test
```

| Suite | Tests | Coverage |
|-------|-------|----------|
| **Contract Errors** | 7 | All 13 error codes + auth/network/unknown |
| **StatusBadge** | 9 | All 7 statuses + CSS class verification |
| **BountyCard** | 7 | Render, link, status badges, address truncation |

**Total: 23 frontend tests passing.**

---

## Deployment

### Contract Deployment (Testnet)

```bash
# One-time setup
./scripts/setup-testnet.sh

# Deploy both contracts
./scripts/deploy.sh --network testnet

# Sample interaction
./scripts/interact.sh --network testnet
```

### Deployed Contracts

| Contract | Address | Network |
|----------|---------|---------|
| Reputation Badge | `CBXO...PLACEHOLDER` | Testnet |
| Bounty Escrow | `CBYO...PLACEHOLDER` | Testnet |

> **Note:** Contract addresses will be populated after the first testnet deployment.
> Run `./scripts/deploy.sh --network testnet` and update this section.

| | |
|---|---|
| **Network** | Stellar Testnet |
| **Deployer** | `G...PLACEHOLDER` |
| **RPC URL** | `https://soroban-testnet.stellar.org` |

### Frontend Deployment (Vercel)

1. Deploy contracts and copy the contract IDs
2. Set environment variables in Vercel dashboard (see `frontend/.env.example`)
3. Push to GitHub — CI runs automatically
4. Vercel auto-deploys from `main` branch

---

## Sample Transaction

| | |
|---|---|
| **Transaction Hash** | `PLACEHOLDER_HASH` |
| **What it did** | Created a bounty, funded it with 100 XLM, submitted work, approved it — triggering fund release to freelancer and soulbound badge mint. |
| **Explorer** | [View on Stellar Explorer](https://testnet.stellarchain.io/txs/PLACEHOLDER_HASH) |

---

## Screenshots

| Screenshot | File | Description |
|------------|------|-------------|
| Mobile UI | `docs/screenshots/mobile-board.png` | Bounty board at 375px width |
| Tablet View | `docs/screenshots/tablet-detail.png` | Bounty detail page at 768px |
| Desktop Dashboard | `docs/screenshots/desktop-dashboard.png` | Client dashboard at 1280px+ |
| CI Pipeline | `docs/screenshots/ci-passing.png` | GitHub Actions workflow run |
| Test Output | `docs/screenshots/tests-passing.png` | `cargo test` + `pnpm test` output |

> **Action:** Drop your screenshots into `docs/screenshots/` with the filenames above.

---

## Future Improvements

- [ ] **Token diversification** — Support any SEP-41 token, not just XLM
- [ ] **Multi-asset escrow** — Split bounty rewards across multiple tokens
- [ ] **On-chain arbitration pool** — Decentralized arbitrator selection via staking
- [ ] **Badge categories & levels** — Tiered badges (bronze/silver/gold) based on bounty value
- [ ] **Reputation score algorithm** — Weighted scoring based on bounty difficulty and completion time
- [ ] **WebSocket event streaming** — Replace polling with real-time push when Soroban RPC adds WebSocket support
- [ ] **IPFS submission storage** — Store work submissions on IPFS instead of URI references
- [ ] **Mobile wallet deep links** — Direct Freighter/Stellar wallet app integration on mobile
- [ ] **Mainnet deployment** — Production deployment with formal audit
- [ ] **Subgraph indexing** — Index contract events for fast historical queries

### Known Limitations

- **Windows development:** Contract tests require Linux/macOS due to MinGW `dlltool` compatibility issues with the `backtrace` crate
- **Single token per bounty:** Each bounty is locked to one SEP-41 token address
- **Polling-based events:** Frontend uses 5-second polling for event streaming (WebSocket support pending in Soroban RPC)
- **No on-chain arbitration pool:** Currently a single arbitrator address per escrow contract
- **Testnet only:** Contracts not yet audited or deployed to mainnet

---

## License

MIT — see [LICENSE](./LICENSE).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).
