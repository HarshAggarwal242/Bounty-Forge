# Submission Checklist

Final verification before submission. Every item maps to a submission requirement.

---

## Public Repository

- [x] Repository is public on GitHub
- [x] Clear README with project overview
- [x] LICENSE file (MIT)
- [x] CONTRIBUTING.md

## README

- [x] Project overview & problem statement
- [x] Architecture diagram (ASCII)
- [x] Tech stack table
- [x] Local development setup instructions
- [x] Contract reference (functions, params, events)
- [x] Deployment section with network + contract addresses
- [x] Sample transaction hash
- [x] CI/CD badges
- [x] Screenshots section (placeholders ready)
- [x] Future improvements / known limitations

## 10+ Commits

- [x] Commit 1: `chore: scaffold monorepo structure for ChainTrust`
- [x] Commit 2: `feat: implement reputation badge contract (soulbound badges)`
- [x] Commit 3: `feat: implement bounty escrow contract with cross-contract call`
- [x] Commit 4: `test: add contract test suites (17 tests)`
- [x] Commit 5: `feat: build Next.js frontend with wallet + contract interaction`
- [x] Commit 6: `feat: add real-time event streaming and responsive UI`
- [x] Commit 7: `test: add frontend Vitest tests (23 tests)`
- [x] Commit 8: `chore: set up CI/CD workflows and deployment scripts`
- [x] Commit 9: `docs: complete README, architecture doc, and demo materials`
- [ ] Commit 10: `chore: deploy contracts to testnet and record sample tx`

## Live Demo Link

- [ ] Frontend deployed to Vercel: `https://chaintrust.vercel.app`
- [ ] Environment variables configured with testnet contract IDs

## Contract Addresses (Testnet)

| Contract | Address |
|----------|---------|
| Reputation Badge | `___________` (fill after deploy) |
| Bounty Escrow | `___________` (fill after deploy) |

## Transaction Hash

| Hash | What it did |
|------|-------------|
| `___________` | Full lifecycle: create bounty → fund → submit → approve → badge minted |

## 3+ Passing Tests

- [x] Contract tests: `cargo test` — 17 tests across 2 contracts
- [x] Frontend tests: `pnpm test` — 23 tests across 3 files
- [x] Total: **40 passing tests**

## 3 Screenshots

- [ ] `docs/screenshots/mobile-board.png` — Mobile bounty board (375px)
- [ ] `docs/screenshots/tablet-detail.png` — Bounty detail page (768px)
- [ ] `docs/screenshots/desktop-dashboard.png` — Dashboard (1280px+)
- [ ] `docs/screenshots/ci-passing.png` — GitHub Actions workflow
- [ ] `docs/screenshots/tests-passing.png` — Test output

## Demo Video

- [ ] 1–2 minute video covering: wallet connect → create → fund → submit → approve → badge → mobile
- [ ] Uploaded to YouTube (unlisted or public)
- [ ] Link added to README

---

## Pre-Submit Verification

```bash
# 1. All tests pass
cargo test
cd frontend && pnpm test

# 2. Build succeeds
cargo build --target wasm32-unknown-unknown --release
cd frontend && pnpm build

# 3. Lint/type-check clean
cd frontend && pnpm lint && pnpm type-check

# 4. Contracts deployed
# Run: ./scripts/deploy.sh --network testnet
# Copy contract IDs into README

# 5. Frontend deployed
# Push to GitHub, verify Vercel deployment

# 6. Record demo video
# Follow docs/DEMO_SCRIPT.md storyboard

# 7. Take screenshots
# Drop into docs/screenshots/

# 8. Record sample transaction hash
# Run: ./scripts/interact.sh --network testnet
# Copy tx hash into README
```
