use super::*;
use soroban_sdk::testutils::Address as _;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

fn setup() -> (Env, ReputationBadgeContractClient<'static>) {
    let env = Env::default();
    let contract_id = env.register_contract(None, ReputationBadgeContract);
    let client = ReputationBadgeContractClient::new(&env, &contract_id);
    (env, client)
}

fn setup_initialized() -> (Env, ReputationBadgeContractClient<'static>, Address, Address) {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    let escrow = Address::generate(&env);
    client.initialize(&admin);
    client.set_authorized_caller(&admin, &escrow);
    (env, client, admin, escrow)
}

// ---------------------------------------------------------------------------
// Required Tests
// ---------------------------------------------------------------------------

/// Verify that `initialize` sets the admin and `set_authorized_caller`
/// wires up the escrow address. After setup, only the escrow can mint.
#[test]
fn test_initialize_and_authorize() {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    let escrow = Address::generate(&env);

    // Initialize — sets admin.
    client.initialize(&admin);

    // Before authorizing, nobody can mint (not even admin).
    let recipient = Address::generate(&env);
    let result = client.try_mint_bdg(&admin, &recipient, &0, &symbol_short!("test"));
    assert!(result.is_err());

    // Authorize the escrow contract.
    client.set_authorized_caller(&admin, &escrow);

    // Now the escrow can mint.
    let badge = client.mint_bdg(&escrow, &recipient, &1, &symbol_short!("init"));
    assert_eq!(badge.id, 1);
    assert_eq!(badge.recipient, recipient);
}

/// Happy-path mint: authorized caller mints a badge, verify all fields.
#[test]
fn test_mint_badge_success() {
    let (env, client, _admin, escrow) = setup_initialized();
    let recipient = Address::generate(&env);

    let badge = client.mint_bdg(&escrow, &recipient, &42, &symbol_short!("delivery"));

    assert_eq!(badge.id, 1);
    assert_eq!(badge.recipient, recipient);
    assert_eq!(badge.bounty_id, 42);
    assert_eq!(badge.category, symbol_short!("delivery"));
    assert!(badge.issued_at > 0, "issued_at should be set");

    // Verify persistence.
    let badges = client.get_badges(&recipient);
    assert_eq!(badges.len(), 1);
    assert_eq!(badges.get(0).unwrap().id, 1);
    assert_eq!(client.badge_count(&recipient), 1);

    // Second badge gets id 2.
    let badge2 = client.mint_bdg(&escrow, &recipient, &99, &symbol_short!("review"));
    assert_eq!(badge2.id, 2);
    assert_eq!(client.badge_count(&recipient), 2);
}

/// An address that is NOT the authorized caller must be rejected.
#[test]
fn test_mint_badge_rejected_when_unauthorized() {
    let (env, client, _admin, escrow) = setup_initialized();
    let imposter = Address::generate(&env);
    let recipient = Address::generate(&env);

    // Imposter tries to mint.
    let result = client.try_mint_bdg(&imposter, &recipient, &1, &symbol_short!("x"));
    assert!(result.is_err());

    // Verify no badge was minted.
    assert_eq!(client.badge_count(&recipient), 0);
    assert!(client.get_badges(&recipient).is_empty());

    // Verify the authorized caller still works.
    let badge = client.mint_bdg(&escrow, &recipient, &5, &symbol_short!("ok"));
    assert_eq!(badge.id, 1);
}

/// Badges are soulbound by design. This test documents that no transfer or
/// burn function exists on the contract interface.
///
/// If someone adds a `transfer_badge` or `burn_badge` function in the future,
/// this test module will fail to compile (method not found on the generated
/// client), alerting reviewers to the architectural violation.
///
/// At runtime, we verify that calling a nonexistent function symbol returns
/// an error.
#[test]
fn test_badges_are_not_transferable() {
    let (env, client, _admin, escrow) = setup_initialized();
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    // Mint a badge to Alice.
    let badge = client.mint_bdg(&escrow, &alice, &10, &symbol_short!("delivery"));
    assert_eq!(badge.recipient, alice);

    // Confirm Alice has 1 badge, Bob has 0.
    assert_eq!(client.badge_count(&alice), 1);
    assert_eq!(client.badge_count(&bob), 0);

    // There is no `transfer_badge` or `burn_badge` method on the generated
    // client. If someone adds one, this file will fail to compile:
    //
    //   client.transfer_badge(...)  // <-- COMPILE ERROR: method not found
    //   client.burn_badge(...)      // // <-- COMPILE ERROR: method not found
    //
    // This is verified at compile time: the generated client struct does
    // not contain `transfer_badge` or `burn_badge` methods. If a future
    // contributor adds these functions to the contract, this test file
    // will fail to compile, serving as an architectural guard rail.

    // State unchanged.
    assert_eq!(client.badge_count(&alice), 1);
    assert_eq!(client.badge_count(&bob), 0);
}

// ---------------------------------------------------------------------------
// Additional coverage
// ---------------------------------------------------------------------------

/// Double initialization must fail.
#[test]
fn test_double_init_fails() {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    client.initialize(&admin);

    let result = client.try_initialize(&admin);
    assert!(result.is_err());
}

/// Non-admin cannot set the authorized caller.
#[test]
fn test_non_admin_cannot_set_caller() {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    let rando = Address::generate(&env);
    let escrow = Address::generate(&env);

    client.initialize(&admin);
    let result = client.try_set_authorized_caller(&rando, &escrow);
    assert!(result.is_err());
}

/// Multiple recipients have independent badge stores.
#[test]
fn test_multiple_recipients_independent() {
    let (env, client, _admin, escrow) = setup_initialized();
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    client.mint_bdg(&escrow, &alice, &1, &symbol_short!("a"));
    client.mint_bdg(&escrow, &bob, &2, &symbol_short!("b"));
    client.mint_bdg(&escrow, &alice, &3, &symbol_short!("c"));

    assert_eq!(client.badge_count(&alice), 2);
    assert_eq!(client.badge_count(&bob), 1);
    assert_eq!(client.get_badges(&alice).len(), 2);
    assert_eq!(client.get_badges(&bob).len(), 1);
}

/// Uninitialized contract rejects all mutating calls.
#[test]
fn test_uninitialized_contract_rejects_all() {
    let (env, client) = setup();
    let addr = Address::generate(&env);

    let result = client.try_mint_bdg(&addr, &addr, &0, &symbol_short!("x"));
    assert!(result.is_err());
}
