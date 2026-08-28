#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, Address, Env, Symbol, Vec,
};

// ---------------------------------------------------------------------------
// Storage Keys
// ---------------------------------------------------------------------------

/// Keys used to persist contract state in the Soroban storage ledger.
#[derive(Clone)]
#[contracttype]
pub enum StorageKey {
    /// Whether `initialize` has been called.
    Initialized,
    /// The admin address set during initialization.
    Admin,
    /// The address authorized to call `mint_badge` (the bounty-escrow contract).
    AuthorizedCaller,
    /// Maps `recipient Address` → `Vec<Badge>` of badges they hold.
    Badges(Address),
    /// Per-recipient badge count, stored separately for O(1) reads.
    BadgeCount(Address),
}

// ---------------------------------------------------------------------------
// Data Types
// ---------------------------------------------------------------------------

/// A soulbound reputation badge issued on-chain.
///
/// Badges are **non-transferable by design**. They represent a verified signal
/// of trust (e.g. "completed a bounty") that is bound to the recipient's
/// Stellar address. This is a deliberate architectural choice:
///
/// * **Anti-Sybil**: Prevents users from buying reputation.
/// * **Accountability**: Reputation follows the actor, not a fungible token.
/// * **Simplicity**: No transfer/burn logic means a smaller attack surface.
///
/// Transferring or burning is intentionally *not* implemented.
#[derive(Clone, Debug, PartialEq, Eq)]
#[contracttype]
pub struct Badge {
    /// Globally unique badge identifier (monotonically increasing).
    pub id: u64,
    /// The Stellar address that received this badge.
    pub recipient: Address,
    /// The bounty this badge was earned from (`0` if not bounty-related).
    pub bounty_id: u64,
    /// Semantic category (e.g. `code_review`, `delivery`, `arbitration`).
    pub category: Symbol,
    /// Ledger timestamp at the moment the badge was minted.
    pub issued_at: u64,
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/// Recoverable errors returned by contract functions (never raw panics).
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The contract has already been initialized; duplicate init is forbidden.
    AlreadyInitialized = 1,
    /// The caller is not the admin and cannot perform this privileged action.
    NotAdmin = 2,
    /// The caller is not the authorized badge minter.
    NotAuthorizedCaller = 3,
    /// The contract has not been initialized yet.
    NotInitialized = 4,
}

// ---------------------------------------------------------------------------
// Global Counter Key
// ---------------------------------------------------------------------------

/// Singleton key for the global badge counter (across all recipients).
const GLOBAL_BADGE_COUNTER: Symbol = symbol_short!("GBCNT");

// ---------------------------------------------------------------------------
// Contract
// ---------------------------------------------------------------------------

#[contract]
pub struct ReputationBadgeContract;

#[contractimpl]
impl ReputationBadgeContract {
    /// Initialize the contract, setting the `admin`.
    ///
    /// Must be called exactly once before any other function. Subsequent calls
    /// return [`Error::AlreadyInitialized`].
    ///
    /// # Arguments
    /// * `admin` — The address that will manage authorized callers.
    pub fn initialize(env: Env, admin: Address) -> Result<(), Error> {
        if env
            .storage()
            .instance()
            .get::<_, bool>(&StorageKey::Initialized)
            .unwrap_or(false)
        {
            return Err(Error::AlreadyInitialized);
        }

        env.storage().instance().set(&StorageKey::Initialized, &true);
        env.storage().instance().set(&StorageKey::Admin, &admin);

        Ok(())
    }

    /// Set (or update) the address that is allowed to mint badges.
    ///
    /// In production this will be the **bounty-escrow** contract address, so
    /// that only completed bissues can trigger badge issuance.
    ///
    /// # Arguments
    /// * `admin` — Must be the initialized admin; will have its auth checked.
    /// * `escrow_contract` — The address to authorize as badge minter.
    ///
    /// # Errors
    /// * [`Error::NotInitialized`] if `initialize` has not been called.
    /// * [`Error::NotAdmin`] if the caller is not the admin.
    pub fn set_authorized_caller(
        env: Env,
        admin: Address,
        escrow_contract: Address,
    ) -> Result<(), Error> {
        Self::ensure_initialized(&env)?;

        let stored_admin: Address = env
            .storage()
            .instance()
            .get(&StorageKey::Admin)
            .ok_or(Error::NotInitialized)?;

        if admin != stored_admin {
            return Err(Error::NotAdmin);
        }

        // Require the admin to have signed this transaction.
        admin.require_auth();

        env.storage()
            .instance()
            .set(&StorageKey::AuthorizedCaller, &escrow_contract);

        Ok(())
    }

    /// Mint a new soulbound reputation badge for `recipient`.
    ///
    /// Only the **authorized caller** (typically the bounty-escrow contract)
    /// may invoke this. The caller's address is checked both via
    /// `require_auth` and against the stored authorized caller.
    ///
    /// Badges are soulbound — no transfer or burn functions exist.
    ///
    /// # Arguments
    /// * `caller` — The invoking address; must equal the authorized caller.
    /// * `recipient` — The Stellar address receiving the badge.
    /// * `bounty_id` — The bounty that earned this badge (`0` if N/A).
    /// * `category` — A short symbol categorizing the badge.
    ///
    /// # Errors
    /// * [`Error::NotInitialized`] if the contract is not initialized.
    /// * [`Error::NotAuthorizedCaller`] if `caller` is not authorized.
    pub fn mint_badge(
        env: Env,
        caller: Address,
        recipient: Address,
        bounty_id: u64,
        category: Symbol,
    ) -> Result<Badge, Error> {
        Self::ensure_initialized(&env)?;

        // Require the caller to authenticate.
        caller.require_auth();

        let authorized: Address = env
            .storage()
            .instance()
            .get(&StorageKey::AuthorizedCaller)
            .ok_or(Error::NotInitialized)?;

        if caller != authorized {
            return Err(Error::NotAuthorizedCaller);
        }

        // --- Build the badge ---
        let global_id: u64 = env
            .storage()
            .instance()
            .get::<_, u64>(&GLOBAL_BADGE_COUNTER)
            .unwrap_or(0);

        let new_id = global_id + 1;
        let issued_at = env.ledger().timestamp();

        let badge = Badge {
            id: new_id,
            recipient: recipient.clone(),
            bounty_id,
            category,
            issued_at,
        };

        // --- Persist ---
        // Append to the recipient's badge list.
        let key = StorageKey::Badges(recipient.clone());
        let mut badges: Vec<Badge> = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or_else(|| Vec::new(&env));
        badges.push_back(badge.clone());
        env.storage().persistent().set(&key, &badges);

        // Increment per-recipient count.
        let count_key = StorageKey::BadgeCount(recipient.clone());
        let count: u32 = env
            .storage()
            .persistent()
            .get(&count_key)
            .unwrap_or(0);
        env.storage()
            .persistent()
            .set(&count_key, &(count + 1));

        // Increment global counter.
        env.storage()
            .instance()
            .set(&GLOBAL_BADGE_COUNTER, &new_id);

        // --- Emit event ---
        // Topic = recipient, Data = badge details.
        env.events()
            .publish((recipient, symbol_short!("badge_mnt")), badge.clone());

        Ok(badge)
    }

    /// Retrieve all badges held by `recipient`.
    ///
    /// Returns an empty vector if the recipient has no badges.
    ///
    /// # Arguments
    /// * `recipient` — The address to query.
    pub fn get_badges(env: Env, recipient: Address) -> Vec<Badge> {
        let key = StorageKey::Badges(recipient);
        env.storage()
            .persistent()
            .get(&key)
            .unwrap_or_else(|| Vec::new(&env))
    }

    /// Return the number of badges held by `recipient`.
    ///
    /// This is an O(1) read backed by a dedicated counter, not a vector len.
    ///
    /// # Arguments
    /// * `recipient` — The address to query.
    pub fn badge_count(env: Env, recipient: Address) -> u32 {
        let key = StorageKey::BadgeCount(recipient);
        env.storage()
            .persistent()
            .get(&key)
            .unwrap_or(0)
    }
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

impl ReputationBadgeContract {
    /// Returns `Ok(())` if the contract has been initialized, otherwise
    /// [`Error::NotInitialized`].
    fn ensure_initialized(env: &Env) -> Result<(), Error> {
        if env
            .storage()
            .instance()
            .get::<_, bool>(&StorageKey::Initialized)
            .unwrap_or(false)
        {
            Ok(())
        } else {
            Err(Error::NotInitialized)
        }
    }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    fn setup() -> (Env, ReputationBadgeContractClient<'static>) {
        let env = Env::default();
        let contract_id = env.register_contract(None, ReputationBadgeContract);
        let client = ReputationBadgeContractClient::new(&env, &contract_id);
        (env, client)
    }

    #[test]
    fn initialize_sets_admin() {
        let (env, client) = setup();
        let admin = Address::generate(&env);
        client.initialize(&admin);
        // Minting without authorized caller should fail.
        let recipient = Address::generate(&env);
        let result = client.try_mint_badge(&admin, &recipient, &0, &symbol_short!("test"));
        assert_eq!(result, Err(soroban_sdk::Error::from(Error::NotAuthorizedCaller)));
    }

    #[test]
    fn double_init_fails() {
        let (env, client) = setup();
        let admin = Address::generate(&env);
        client.initialize(&admin);
        let result = client.try_initialize(&admin);
        assert_eq!(result, Err(soroban_sdk::Error::from(Error::AlreadyInitialized)));
    }

    #[test]
    fn mint_badge_success() {
        let (env, client) = setup();
        let admin = Address::generate(&env);
        let escrow = Address::generate(&env);
        let recipient = Address::generate(&env);

        client.initialize(&admin);
        client.set_authorized_caller(&admin, &escrow);

        let badge = client.mint_badge(&escrow, &recipient, &42, &symbol_short!("delivery"));
        assert_eq!(badge.id, 1);
        assert_eq!(badge.recipient, recipient);
        assert_eq!(badge.bounty_id, 42);
        assert_eq!(badge.category, symbol_short!("delivery"));
        assert!(badge.issued_at > 0);
    }

    #[test]
    fn unauthorized_caller_rejected() {
        let (env, client) = setup();
        let admin = Address::generate(&env);
        let escrow = Address::generate(&env);
        let imposter = Address::generate(&env);
        let recipient = Address::generate(&env);

        client.initialize(&admin);
        client.set_authorized_caller(&admin, &escrow);

        let result = client.try_mint_badge(&imposter, &recipient, &1, &symbol_short!("x"));
        assert_eq!(result, Err(soroban_sdk::Error::from(Error::NotAuthorizedCaller)));
    }

    #[test]
    fn non_admin_cannot_set_caller() {
        let (env, client) = setup();
        let admin = Address::generate(&env);
        let rando = Address::generate(&env);
        let escrow = Address::generate(&env);

        client.initialize(&admin);
        let result = client.try_set_authorized_caller(&rando, &escrow);
        assert_eq!(result, Err(soroban_sdk::Error::from(Error::NotAdmin)));
    }

    #[test]
    fn get_badges_and_count() {
        let (env, client) = setup();
        let admin = Address::generate(&env);
        let escrow = Address::generate(&env);
        let recipient = Address::generate(&env);

        client.initialize(&admin);
        client.set_authorized_caller(&admin, &escrow);

        assert_eq!(client.badge_count(&recipient), 0);
        assert!(client.get_badges(&recipient).is_empty());

        client.mint_badge(&escrow, &recipient, &10, &symbol_short!("code"));
        client.mint_badge(&escrow, &recipient, &20, &symbol_short!("review"));

        assert_eq!(client.badge_count(&recipient), 2);
        assert_eq!(client.get_badges(&recipient).len(), 2);
    }

    #[test]
    fn multiple_recipients_independent() {
        let (env, client) = setup();
        let admin = Address::generate(&env);
        let escrow = Address::generate(&env);
        let alice = Address::generate(&env);
        let bob = Address::generate(&env);

        client.initialize(&admin);
        client.set_authorized_caller(&admin, &escrow);

        client.mint_badge(&escrow, &alice, &1, &symbol_short!("a"));
        client.mint_badge(&escrow, &bob, &2, &symbol_short!("b"));
        client.mint_badge(&escrow, &alice, &3, &symbol_short!("c"));

        assert_eq!(client.badge_count(&alice), 2);
        assert_eq!(client.badge_count(&bob), 1);
    }
}
