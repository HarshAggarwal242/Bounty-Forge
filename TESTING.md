# Testing

## Quick Start

```bash
# Run all contract tests
cargo test

# Run a specific contract's tests
cargo test -p reputation-badge
cargo test -p bounty-escrow

# Run a specific test by name
cargo test -p reputation-badge test_mint_badge_success
cargo test -p bounty-escrow test_full_happy_path

# With output displayed
cargo test -- --nocapture

# Check tests compile without running (useful on Windows)
cargo check --tests
```

## Test Suites

### Reputation Badge (`/contracts/reputation-badge/src/test.rs`)

| Test | What it covers |
|------|---------------|
| `test_initialize_and_authorize` | Init flow, admin setup, authorized caller wiring |
| `test_mint_badge_success` | Happy-path mint, field verification, persistence, counter increment |
| `test_mint_badge_rejected_when_unauthorized` | Unauthorized caller rejection, state preservation |
| `test_badges_are_not_transferable` | Compile-time invariant: no transfer/burn methods on generated client |
| `test_double_init_fails` | Duplicate initialization guard |
| `test_non_admin_cannot_set_caller` | Admin-only access control on set_authorized_caller |
| `test_multiple_recipients_independent` | Isolated badge stores per address |
| `test_uninitialized_contract_rejects_all` | All mutating calls fail before init |

### Bounty Escrow (`/contracts/bounty-escrow/src/test.rs`)

| Test | What it covers |
|------|---------------|
| `test_full_happy_path` | **Key integration test**: create → fund → submit → approve, verifies freelancer token balance AND cross-contract badge mint |
| `test_cannot_approve_unsubmitted_bounty` | Status guard: approve fails on Created and Funded bounties |
| `test_dispute_and_resolution_split` | Full dispute flow: submit → dispute → 60/40 arbitrator split, balance verification |
| `test_cancel_bounty_before_funding` | Cancel from Created status, no tokens move |
| `test_unauthorized_approve_rejected` | Auth guard: non-client cannot approve |
| `test_cancel_funded_bounty_refunds` | Cancel from Funded status triggers token refund |
| `test_double_init_fails` | Duplicate initialization guard |
| `test_list_bounties_filter` | Status-filtered bounty listing |
| `test_non_arbitrator_cannot_resolve` | Arbitrator-only access control |

### Mock Token (`MockToken` in bounty-escrow test.rs)

A minimal SEP-41 mock used by bounty-escrow tests. Provides:
- `init(holder, amount)` — seed initial balance
- `transfer(from, to, amount)` — track balance changes
- `balance(account)` — read current balance

## Architecture Notes

- Tests use `soroban_sdk::testutils` which runs contracts in a Soroban VM sandbox.
- Cross-contract calls (bounty-escrow → reputation-badge) are tested end-to-end in `test_full_happy_path`.
- The soulbound invariant is enforced at **compile time**: the generated contract client has no `transfer_badge` or `burn_badge` methods.

## Platform Requirements

Tests require Linux or macOS. On Windows, `cargo check --tests` verifies compilation but the test runner's linking step requires a compatible toolchain.
