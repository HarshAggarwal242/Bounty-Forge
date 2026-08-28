# ChainTrust — On-Chain Escrow & Reputation Protocol

## Problem Statement

Online marketplaces and freelance platforms rely on centralized intermediaries to
handle escrow payments and build trust through reputation. This creates several
problems:

- **High fees** — Platforms take 5–20% cuts for mediating trust.
- **Censorship & lock-in** — Centralized operators can freeze funds, ban users, or
  unilaterally change terms.
- **Opaque reputation** — Reputation data is siloed; a seller's history on one
  platform doesn't transfer to another.
- **Slow settlements** — Cross-border payments can take days and carry heavy FX fees.

**ChainTrust** solves this by moving escrow and reputation on-chain using Soroban
smart contracts on Stellar. Anyone can deploy bounties, accept work, and earn
verifiable, portable reputation — all without a middleman.

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                         Frontend (Next.js)                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────────┐ │
│  │  Wallet   │  │  Bounty  │  │ Profile  │  │  Reputation     │ │
│  │  Connect  │  │  Board   │  │  Page    │  │  Dashboard      │ │
│  └─────┬─────┘  └─────┬────┘  └────┬─────┘  └───────┬──────────┘│
│        │              │            │                 │           │
│        └──────────────┴────────────┴─────────────────┘           │
│                          │                                       │
│                    soroban-client SDK                             │
└──────────────────────────┼───────────────────────────────────────┘
                           │
              ┌────────────┴────────────┐
              │   Stellar Network       │
              │                         │
   ┌──────────┴──────────┐  ┌──────────┴──────────┐
   │   Bounty Escrow      │  │  Reputation Badge   │
   │   Contract           │  │  Contract           │
   │                      │  │  (Soulbound)        │
   │  • Create bounty     │  │  • Mint badge       │
   │  • Accept & stake    │  │  • Query badges     │
   │  • Submit work       │  │  • Badge count      │
   │  • Approve / dispute │  │                     │
   │  • Release funds     │  │  ✗ No transfer      │
   └──────────────────────┘  │  ✗ No burn          │
                             └─────────────────────┘
```

---

## Tech Stack

| Layer              | Technology                          | Purpose                                |
| ------------------ | ----------------------------------- | -------------------------------------- |
| Smart Contracts    | Soroban (Rust)                      | On-chain escrow & reputation logic     |
| Contract Language  | Rust + Soroban SDK                  | Type-safe, WASM-compiled contracts     |
| Blockchain         | Stellar (Testnet → Mainnet)         | Fast, low-cost settlement layer        |
| Frontend           | Next.js 14+ (App Router, TS)       | UI for interacting with contracts      |
| Styling            | Tailwind CSS                        | Utility-first CSS                      |
| Wallet Integration | Stellar Wallet Kit / Freighter      | Browser wallet connection              |
| SDK                | soroban-client (JS/TS)              | Contract invocation from frontend      |
| Tooling            | Cargo workspace, pnpm               | Monorepo management                    |
| CI/CD              | GitHub Actions (Phase 6)            | Automated tests & deploys              |
| Docs               | Markdown (in `/docs`)               | Architecture & API documentation       |

### Soulbound Badges

Reputation badges are **non-transferable by design**. This is a deliberate
architectural choice:

- **Anti-Sybil** — Prevents users from buying or farming reputation.
- **Accountability** — Reputation follows the actor, not a fungible token.
- **Simplicity** — No transfer/burn logic means a smaller attack surface.

The contract intentionally exposes no `transfer` or `burn` functions.

---

## Contract Reference

> Full API docs will be generated in Phase 7. Below is a quick reference.

### Reputation Badge Contract

| Function                    | Auth Required       | Description                              |
| --------------------------- | ------------------- | ---------------------------------------- |
| `initialize(admin)`         | —                   | Set admin (once only)                    |
| `set_authorized_caller(..)` | Admin               | Authorize escrow contract as minter      |
| `mint_badge(..)`            | Authorized caller   | Issue a soulbound badge                  |
| `get_badges(addr)`          | —                   | List all badges for an address           |
| `badge_count(addr)`         | —                   | O(1) badge count for an address          |

---

## Local Development

### Prerequisites

| Tool     | Version | Install                                    |
| -------- | ------- | ------------------------------------------ |
| Rust     | 1.80+   | https://rustup.rs                           |
| Soroban | latest  | `cargo install --locked soroban-cli`       |
| Node.js  | 20+     | https://nodejs.org                          |
| pnpm     | 9+      | `npm install -g pnpm`                      |

### Quick Start

```bash
# Clone the repo
git clone https://github.com/YOUR_ORG/chaintrust.git
cd chaintrust

# Install contract dependencies
cargo build

# Install frontend dependencies
cd frontend && pnpm install

# Run frontend dev server
pnpm dev
```

### Contract Deployment (Testnet)

```bash
# Generate a deployer identity
soroban keys generate deployer

# Fund the deployer on testnet
soroban network add testnet --rpc-url https://soroban-testnet.stellar.org
soroban keys fund deployer --network testnet

# Deploy contracts (scripts coming in Phase 5)
./scripts/deploy.sh
```

---

## Project Structure

```
chaintrust/
├── contracts/
│   ├── reputation-badge/   # Soroban contract: badge issuance & reputation
│   └── bounty-escrow/      # Soroban contract: bounty escrow & settlement
├── frontend/               # Next.js app (TypeScript, Tailwind, App Router)
├── scripts/                # Deployment & interaction scripts
├── docs/                   # Architecture & API docs
└── .github/workflows/      # CI/CD (Phase 6)
```

---

## License

MIT — see [LICENSE](./LICENSE).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).
