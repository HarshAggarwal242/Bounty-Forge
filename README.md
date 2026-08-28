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
| `mint_bdg(..)`            | Authorized caller   | Issue a soulbound badge                  |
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
# One-time testnet setup
./scripts/setup-testnet.sh

# Deploy both contracts and wire them together
./scripts/deploy.sh --network testnet

# Run a sample interaction
./scripts/interact.sh --network testnet
```

### Frontend Deployment (Vercel)

1. Deploy contracts (above) and copy the contract IDs
2. Create `frontend/.env.local` with the contract IDs (see `frontend/.env.example`)
3. Push to GitHub — the `frontend-ci.yml` workflow runs lint/test/build
4. Connect the repo to [Vercel](https://vercel.com) and deploy

Required environment variables on Vercel:

| Variable | Value |
|----------|-------|
| `NEXT_PUBLIC_SOROBAN_RPC_URL` | `https://soroban-testnet.stellar.org` |
| `NEXT_PUBLIC_STELLAR_NETWORK` | `Test SDF Future Network ; October 2022` |
| `NEXT_PUBLIC_NETWORK_NAME` | `Testnet` |
| `NEXT_PUBLIC_BOUNTY_ESCROW_CONTRACT` | (from deploy.sh output) |
| `NEXT_PUBLIC_REPUTATION_BADGE_CONTRACT` | (from deploy.sh output) |

### CI/CD

| Workflow | Trigger | What it does |
|----------|---------|-------------|
| `contracts-ci.yml` | Push/PR to `contracts/` | fmt, clippy, test, build WASM |
| `frontend-ci.yml` | Push/PR to `frontend/` | lint, type-check, test, build |
| `deploy.yml` | Manual dispatch or tag push | Deploy contracts to testnet |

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
