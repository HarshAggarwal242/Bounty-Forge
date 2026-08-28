use super::*;
use soroban_sdk::testutils::Address as _;
use soroban_sdk::{contract, contractimpl, contracttype};

// ===========================================================================
// Mock SEP-41 Token Contract
// ===========================================================================

/// A minimal mock SEP-41 token for testing. Tracks balances and always
/// succeeds on transfer (no auth checks needed in test env).
#[derive(Clone)]
#[contracttype]
enum MockTokenKey {
    Balance(Address),
}

#[contract]
pub struct MockToken;

#[contractimpl]
impl MockToken {
    /// Initialize with `amount` minted to `holder`.
    pub fn init(env: Env, holder: Address, amount: i128) {
        env.storage()
            .persistent()
            .set(&MockTokenKey::Balance(holder), &amount);
    }

    /// SEP-41 transfer: move `amount` from `from` to `to`.
    pub fn transfer(
        env: Env,
        from: Address,
        to: Address,
        amount: i128,
    ) -> token::TransferResult {
        let from_key = MockTokenKey::Balance(from.clone());
        let to_key = MockTokenKey::Balance(to.clone());

        let from_bal: i128 = env.storage().persistent().get(&from_key).unwrap_or(0);
        let to_bal: i128 = env.storage().persistent().get(&to_key).unwrap_or(0);

        env.storage()
            .persistent()
            .set(&from_key, &(from_bal - amount));
        env.storage()
            .persistent()
            .set(&to_key, &(to_bal + amount));

        token::TransferResult::Success
    }

    /// Read balance (test helper).
    pub fn balance(env: Env, account: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&MockTokenKey::Balance(account))
            .unwrap_or(0)
    }
}

// ===========================================================================
// Test Helpers
// ===========================================================================

/// Deploy all three contracts, wire them together.
fn setup_full() -> (
    Env,
    BountyEscrowContractClient<'static>,
    reputation_badge::ReputationBadgeContractClient<'static>,
    MockTokenClient<'static>,
    Address, // admin
    Address, // arbitrator
    Address, // token address
) {
    let env = Env::default();

    // Deploy reputation-badge.
    let rep_id = env.register_contract(None, reputation_badge::ReputationBadgeContract);
    let rep_client = reputation_badge::ReputationBadgeContractClient::new(&env, &rep_id);

    // Deploy bounty-escrow.
    let esc_id = env.register_contract(None, BountyEscrowContract);
    let esc_client = BountyEscrowContractClient::new(&env, &esc_id);

    // Deploy mock token.
    let token_id = env.register_contract(None, MockToken);
    let token_client = MockTokenClient::new(&env, &token_id);

    let admin = Address::generate(&env);
    let arbitrator = Address::generate(&env);

    // Wire: reputation badge authorizes the escrow contract as minter.
    rep_client.initialize(&admin);
    rep_client.set_authorized_caller(&admin, &esc_id);

    // Wire: escrow knows about the reputation contract + arbitrator.
    esc_client.initialize(&admin, &rep_id, &arbitrator);

    (
        env,
        esc_client,
        rep_client,
        token_client,
        admin,
        arbitrator,
        token_id,
    )
}

// ===========================================================================
// Required Tests
// ===========================================================================

/// **Key integration test**: full bounty lifecycle with cross-contract badge
/// mint verification.
///
/// Flow: create → fund → submit → approve
/// Verify:
///   1. Freelancer's token balance increased by the reward amount.
///   2. A badge was minted on the reputation contract for the freelancer.
///   3. Bounty status is Approved.
#[test]
fn test_full_happy_path() {
    let (env, esc, rep, token, _admin, _arb, token_addr) = setup_full();
    let client = Address::generate(&env);
    let freelancer = Address::generate(&env);

    let reward: i128 = 5_000;
    let deadline = env.ledger().timestamp() + 10_000;

    // Give the client some tokens.
    token.init(&client, &10_000);

    // 1. Create bounty.
    let bounty_id = esc.create_bounty(
        &client,
        &String::from_str(&env, "Build API"),
        &String::from_str(&env, "REST API for auth"),
        &reward,
        &token_addr,
        &deadline,
    );
    assert_eq!(bounty_id, 1);

    let bounty = esc.get_bounty(&bounty_id);
    assert_eq!(bounty.status, BountyStatus::Created);

    // 2. Fund bounty (client → escrow).
    esc.fund_bounty(&client, &bounty_id);
    let bounty = esc.get_bounty(&bounty_id);
    assert_eq!(bounty.status, BountyStatus::Funded);

    // 3. Submit work (freelancer).
    esc.submit_work(
        &freelancer,
        &bounty_id,
        &String::from_str(&env, "ipfs://Qm123"),
    );
    let bounty = esc.get_bounty(&bounty_id);
    assert_eq!(bounty.status, BountyStatus::Submitted);
    assert_eq!(bounty.freelancer, Some(freelancer.clone()));
    assert_eq!(
        bounty.submission_uri,
        Some(String::from_str(&env, "ipfs://Qm123"))
    );

    // 4. Approve work (client → freelancer paid + badge minted).
    esc.approve_work(&client, &bounty_id);

    let bounty = esc.get_bounty(&bounty_id);
    assert_eq!(bounty.status, BountyStatus::Approved);

    // --- Verify freelancer received tokens ---
    let freelancer_balance = token.balance(&freelancer);
    assert_eq!(
        freelancer_balance, reward,
        "freelancer should have received the full reward"
    );

    // --- Verify badge was minted via cross-contract call ---
    let badge_count = rep.badge_count(&freelancer);
    assert_eq!(
        badge_count, 1,
        "freelancer should have exactly 1 reputation badge"
    );

    let badges = rep.get_badges(&freelancer);
    let badge = badges.get(0).unwrap();
    assert_eq!(badge.recipient, freelancer);
    assert_eq!(badge.bounty_id, bounty_id);
    assert_eq!(badge.category, symbol_short!("delivery"));
}

/// Cannot approve a bounty that hasn't been submitted yet.
#[test]
fn test_cannot_approve_unsubmitted_bounty() {
    let (env, esc, _rep, token, _admin, _arb, token_addr) = setup_full();
    let client = Address::generate(&env);

    let bounty_id = esc.create_bounty(
        &client,
        &String::from_str(&env, "Task"),
        &String::from_str(&env, "Desc"),
        &1_000,
        &token_addr,
        &(env.ledger().timestamp() + 500),
    );

    // Try to approve a Created bounty.
    let result = esc.try_approve_work(&client, &bounty_id);
    assert!(result.is_err());

    // Fund it, try again — still can't approve a Funded bounty.
    token.init(&client, &5_000);
    esc.fund_bounty(&client, &bounty_id);
    let result = esc.try_approve_work(&client, &bounty_id);
    assert!(result.is_err());
}

/// Dispute → arbitrator resolves with a 60/40 split.
#[test]
fn test_dispute_and_resolution_split() {
    let (env, esc, _rep, token, _admin, arbitrator, token_addr) = setup_full();
    let client = Address::generate(&env);
    let freelancer = Address::generate(&env);

    let reward: i128 = 10_000;

    // Set up: create, fund, submit, then dispute.
    token.init(&client, &20_000);
    let bounty_id = esc.create_bounty(
        &client,
        &String::from_str(&env, "Task"),
        &String::from_str(&env, "Desc"),
        &reward,
        &token_addr,
        &(env.ledger().timestamp() + 5000),
    );
    esc.fund_bounty(&client, &bounty_id);
    esc.submit_work(
        &freelancer,
        &bounty_id,
        &String::from_str(&env, "work.pdf"),
    );

    // Freelancer raises dispute.
    esc.raise_dispute(
        &freelancer,
        &bounty_id,
        &String::from_str(&env, "scope creep"),
    );
    let bounty = esc.get_bounty(&bounty_id);
    assert_eq!(bounty.status, BountyStatus::Disputed);

    // Arbitrator resolves: 60% to freelancer (6000), 40% to client (4000).
    esc.resolve_dispute(&arbitrator, &bounty_id, &6000);

    let bounty = esc.get_bounty(&bounty_id);
    assert_eq!(bounty.status, BountyStatus::Resolved);

    let freelancer_balance = token.balance(&freelancer);
    assert_eq!(freelancer_balance, 6_000, "freelancer should get 60%");

    let client_balance = token.balance(&client);
    // Client started with 20000, spent 10000 funding, got 4000 back = 14000.
    assert_eq!(client_balance, 14_000, "client should get refund of 40%");
}

/// Cancel a bounty before funding — no tokens move.
#[test]
fn test_cancel_bounty_before_funding() {
    let (env, esc, _rep, _token, _admin, _arb, token_addr) = setup_full();
    let client = Address::generate(&env);

    let bounty_id = esc.create_bounty(
        &client,
        &String::from_str(&env, "Task"),
        &String::from_str(&env, "Desc"),
        &500,
        &token_addr,
        &(env.ledger().timestamp() + 500),
    );

    esc.cancel_bounty(&client, &bounty_id);
    let bounty = esc.get_bounty(&bounty_id);
    assert_eq!(bounty.status, BountyStatus::Cancelled);
}

/// A non-client cannot approve the bounty.
#[test]
fn test_unauthorized_approve_rejected() {
    let (env, esc, _rep, token, _admin, _arb, token_addr) = setup_full();
    let client = Address::generate(&env);
    let freelancer = Address::generate(&env);
    let outsider = Address::generate(&env);

    token.init(&client, &5_000);
    let bounty_id = esc.create_bounty(
        &client,
        &String::from_str(&env, "Task"),
        &String::from_str(&env, "Desc"),
        &1_000,
        &token_addr,
        &(env.ledger().timestamp() + 500),
    );
    esc.fund_bounty(&client, &bounty_id);
    esc.submit_work(
        &freelancer,
        &bounty_id,
        &String::from_str(&env, "proof"),
    );

    // Outsider tries to approve.
    let result = esc.try_approve_work(&outsider, &bounty_id);
    assert!(result.is_err());

    // Bounty still in Submitted status.
    let bounty = esc.get_bounty(&bounty_id);
    assert_eq!(bounty.status, BountyStatus::Submitted);
}

// ===========================================================================
// Additional coverage
// ===========================================================================

/// Cancel a funded bounty refunds tokens to the client.
#[test]
fn test_cancel_funded_bounty_refunds() {
    let (env, esc, _rep, token, _admin, _arb, token_addr) = setup_full();
    let client = Address::generate(&env);

    token.init(&client, &5_000);
    let bounty_id = esc.create_bounty(
        &client,
        &String::from_str(&env, "Task"),
        &String::from_str(&env, "Desc"),
        &2_000,
        &token_addr,
        &(env.ledger().timestamp() + 500),
    );
    esc.fund_bounty(&client, &bounty_id);

    // Client should have 3000 left (5000 - 2000).
    assert_eq!(token.balance(&client), 3_000);

    esc.cancel_bounty(&client, &bounty_id);

    // Client refunded: 3000 + 2000 = 5000.
    assert_eq!(token.balance(&client), 5_000);
    let bounty = esc.get_bounty(&bounty_id);
    assert_eq!(bounty.status, BountyStatus::Cancelled);
}

/// Double init fails.
#[test]
fn test_double_init_fails() {
    let (_env, esc, _rep, _token, admin, arb, token_addr) = setup_full();
    let result = esc.try_initialize(&admin, &token_addr, &arb);
    assert!(result.is_err());
}

/// List bounties filtered by status.
#[test]
fn test_list_bounties_filter() {
    let (env, esc, _rep, _token, _admin, _arb, token_addr) = setup_full();
    let client = Address::generate(&env);

    let id1 = esc.create_bounty(
        &client,
        &String::from_str(&env, "A"),
        &String::from_str(&env, "Desc"),
        &100,
        &token_addr,
        &(env.ledger().timestamp() + 500),
    );
    let id2 = esc.create_bounty(
        &client,
        &String::from_str(&env, "B"),
        &String::from_str(&env, "Desc"),
        &200,
        &token_addr,
        &(env.ledger().timestamp() + 500),
    );

    esc.cancel_bounty(&client, &id1);

    let cancelled = esc.list_bounties(&Some(BountyStatus::Cancelled));
    assert_eq!(cancelled.len(), 1);
    assert_eq!(cancelled.get(0).unwrap().id, id1);

    let created = esc.list_bounties(&Some(BountyStatus::Created));
    assert_eq!(created.len(), 1);
    assert_eq!(created.get(0).unwrap().id, id2);

    let all = esc.list_bounties(&None);
    assert_eq!(all.len(), 2);
}

/// Non-arbitrator cannot resolve disputes.
#[test]
fn test_non_arbitrator_cannot_resolve() {
    let (env, esc, _rep, token, _admin, _arb, token_addr) = setup_full();
    let client = Address::generate(&env);
    let freelancer = Address::generate(&env);
    let rando = Address::generate(&env);

    token.init(&client, &5_000);
    let bounty_id = esc.create_bounty(
        &client,
        &String::from_str(&env, "Task"),
        &String::from_str(&env, "Desc"),
        &1_000,
        &token_addr,
        &(env.ledger().timestamp() + 500),
    );
    esc.fund_bounty(&client, &bounty_id);
    esc.submit_work(
        &freelancer,
        &bounty_id,
        &String::from_str(&env, "work"),
    );
    esc.raise_dispute(
        &client,
        &bounty_id,
        &String::from_str(&env, "bad work"),
    );

    let result = esc.try_resolve_dispute(&rando, &bounty_id, &5000);
    assert!(result.is_err());
}
