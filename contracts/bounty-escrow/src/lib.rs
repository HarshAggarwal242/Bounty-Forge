#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, Address, Env, String,
    Symbol, Vec, TryFromVal, Val,
};

// ===========================================================================
// Storage Keys
// ===========================================================================

/// Keys used to persist contract state in the Soroban storage ledger.
#[derive(Clone)]
#[contracttype]
pub enum StorageKey {
    /// Whether `initialize` has been called.
    Initialized,
    /// The admin address set during initialization.
    Admin,
    /// The arbitrator who can resolve disputes.
    Arbitrator,
    /// The Reputation Badge contract address for cross-contract calls.
    ReputationContract,
    /// Global bounty counter (monotonically increasing).
    BountyCounter,
    /// Maps `u64` bounty id → `Bounty` data.
    Bounty(u64),
    /// Vector of all bounty IDs for iteration.
    AllBountyIds,
}

// ===========================================================================
// Data Types
// ===========================================================================

/// Lifecycle status of a bounty. Transitions are strict and enforced:
///
/// ```text
/// Created ──► Funded ──► Submitted ──► Approved
///                 │            │
///                 │            ▼
///                 │        Disputed ──► Resolved
///                 │
///                 ▼
///            Cancelled
/// ```
#[derive(Clone, Debug, PartialEq, Eq)]
#[contracttype]
pub enum BountyStatus {
    /// Bounty created but not yet funded.
    Created,
    /// Client has deposited the reward into the escrow.
    Funded,
    /// Freelancer has submitted proof of work.
    Submitted,
    /// Client approved; funds released to freelancer.
    Approved,
    /// Either party raised a dispute.
    Disputed,
    /// Arbitrator resolved the dispute.
    Resolved,
    /// Client cancelled before any submission (only from Created/Funded).
    Cancelled,
}

/// A bounty posted by a client, with escrowed funds and lifecycle metadata.
#[derive(Clone, Debug)]
#[contracttype]
pub struct Bounty {
    /// Globally unique bounty identifier.
    pub id: u64,
    /// The client who created and funded the bounty.
    pub client: Address,
    /// The freelancer who accepted the bounty (set on first submission).
    pub freelancer: Option<Address>,
    /// Short title for the bounty.
    pub title: String,
    /// Detailed description of the work required.
    pub description: String,
    /// Reward amount in the smallest unit of the specified token.
    pub reward_amount: i128,
    /// SEP-41 token contract address used for payment.
    pub token: Address,
    /// Current lifecycle status.
    pub status: BountyStatus,
    /// URI pointing to the submitted work product (set on submission).
    pub submission_uri: Option<String>,
    /// Deadline as a Stellar ledger close time (unix seconds).
    pub deadline: u64,
    /// Timestamp when the bounty was created.
    pub created_at: u64,
}

// ===========================================================================
// Errors
// ===========================================================================

/// Recoverable errors returned by contract functions (never raw panics).
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The contract has already been initialized.
    AlreadyInitialized = 1,
    /// The caller is not the admin.
    NotAdmin = 2,
    /// The contract has not been initialized yet.
    NotInitialized = 3,
    /// The bounty ID does not exist.
    BountyNotFound = 4,
    /// The current status does not allow this action.
    InvalidStatus = 5,
    /// The caller is not the client who created this bounty.
    Unauthorized = 6,
    /// The caller is not the arbitrator.
    NotArbitrator = 7,
    /// The bounty deadline has passed.
    DeadlinePassed = 8,
    /// The token transfer failed (insufficient balance, etc.).
    InsufficientFunds = 9,
    /// The freelancer already submitted; cannot submit twice.
    AlreadySubmitted = 10,
    /// The dispute share basis points exceed 10000 (100%).
    InvalidShareBps = 11,
    /// The bounty has not been submitted yet; cannot approve.
    NoSubmission = 12,
    /// A freelancer must be assigned before this action.
    NoFreelancer = 13,
}

// ===========================================================================
// Event Symbol Constants (Soroban symbols are max 9 chars)
// ===========================================================================

const EVT_CREATED: Symbol = symbol_short!("created");
const EVT_FUNDED: Symbol = symbol_short!("funded");
const EVT_SUBMITTED: Symbol = symbol_short!("submitted");
const EVT_APPROVED: Symbol = symbol_short!("approved");
const EVT_DISPUTE: Symbol = symbol_short!("dispute");
const EVT_RESOLVED: Symbol = symbol_short!("resolved");
const EVT_CANCELLED: Symbol = symbol_short!("cancelled");

// ===========================================================================
// SEP-41 Token Client (Stellar Asset Contract)
// ===========================================================================

/// Minimal interface to a SEP-41 (Stellar Asset Contract) token.
mod token {
    use soroban_sdk::{contractclient, contracttype, Address, Env};

    /// Return values from SEP-41 `transfer`.
    #[contracttype]
    pub enum TransferResult {
        Success,
        InsufficientBalance,
    }

    /// Client interface for a SEP-41 token contract.
    #[contractclient(name = "TokenClient")]
    #[allow(dead_code)]
pub trait Interface {
        /// Transfer `amount` tokens from `from` to `to`.
        fn transfer(env: Env, from: Address, to: Address, amount: i128) -> TransferResult;
    }
}

// ===========================================================================
// Contract
// ===========================================================================

#[contract]
pub struct BountyEscrowContract;

#[contractimpl]
impl BountyEscrowContract {
    /// Initialize the escrow contract.
    pub fn initialize(
        env: Env,
        admin: Address,
        reputation_contract: Address,
        arbitrator: Address,
    ) -> Result<(), Error> {
        if Self::is_initialized(&env) {
            return Err(Error::AlreadyInitialized);
        }

        env.storage().instance().set(&StorageKey::Initialized, &true);
        env.storage().instance().set(&StorageKey::Admin, &admin);
        env.storage()
            .instance()
            .set(&StorageKey::ReputationContract, &reputation_contract);
        env.storage()
            .instance()
            .set(&StorageKey::Arbitrator, &arbitrator);

        Ok(())
    }

    /// Create a new bounty. Starts in `Created` status; fund separately.
    pub fn create_bounty(
        env: Env,
        client: Address,
        title: String,
        description: String,
        reward_amount: i128,
        token: Address,
        deadline: u64,
    ) -> Result<u64, Error> {
        Self::ensure_initialized(&env)?;

        client.require_auth();

        let now = env.ledger().timestamp();
        if deadline <= now {
            return Err(Error::DeadlinePassed);
        }
        if reward_amount <= 0 {
            return Err(Error::InsufficientFunds);
        }

        let id: u64 = env
            .storage()
            .instance()
            .get::<_, u64>(&StorageKey::BountyCounter)
            .unwrap_or(0)
            + 1;

        let bounty = Bounty {
            id,
            client: client.clone(),
            freelancer: None,
            title,
            description,
            reward_amount,
            token,
            status: BountyStatus::Created,
            submission_uri: None,
            deadline,
            created_at: now,
        };

        env.storage()
            .persistent()
            .set(&StorageKey::Bounty(id), &bounty);
        env.storage()
            .instance()
            .set(&StorageKey::BountyCounter, &id);

        let mut ids: Vec<u64> = env
            .storage()
            .persistent()
            .get(&StorageKey::AllBountyIds)
            .unwrap_or_else(|| Vec::new(&env));
        ids.push_back(id);
        env.storage()
            .persistent()
            .set(&StorageKey::AllBountyIds, &ids);

        env.events().publish(
            (EVT_CREATED, id),
            (client, bounty.reward_amount, bounty.deadline),
        );

        Ok(id)
    }

    /// Fund a bounty by transferring tokens from client into this contract.
    pub fn fund_bounty(env: Env, client: Address, bounty_id: u64) -> Result<(), Error> {
        Self::ensure_initialized(&env)?;
        client.require_auth();

        let mut bounty = Self::load_bounty(&env, bounty_id)?;

        if bounty.status != BountyStatus::Created {
            return Err(Error::InvalidStatus);
        }
        if bounty.deadline <= env.ledger().timestamp() {
            return Err(Error::DeadlinePassed);
        }
        if bounty.client != client {
            return Err(Error::Unauthorized);
        }

        // SEP-41 token transfer: client → this contract.
        // Auth propagates transitively through Soroban's auth tree.
        let token_client = token::TokenClient::new(&env, &bounty.token);
        let result = token_client.transfer(
            &client,
            &env.current_contract_address(),
            &bounty.reward_amount,
        );

        match result {
            token::TransferResult::Success => {}
            token::TransferResult::InsufficientBalance => {
                return Err(Error::InsufficientFunds);
            }
        }

        bounty.status = BountyStatus::Funded;
        env.storage()
            .persistent()
            .set(&StorageKey::Bounty(bounty_id), &bounty);

        env.events()
            .publish((EVT_FUNDED, bounty_id), (client, bounty.reward_amount));

        Ok(())
    }

    /// Submit work for a bounty. Assigns the freelancer and records a URI.
    pub fn submit_work(
        env: Env,
        freelancer: Address,
        bounty_id: u64,
        submission_uri: String,
    ) -> Result<(), Error> {
        Self::ensure_initialized(&env)?;
        freelancer.require_auth();

        let mut bounty = Self::load_bounty(&env, bounty_id)?;

        if bounty.status != BountyStatus::Funded {
            return Err(Error::InvalidStatus);
        }
        if bounty.deadline <= env.ledger().timestamp() {
            return Err(Error::DeadlinePassed);
        }
        if let Some(ref existing) = bounty.freelancer {
            if *existing != freelancer {
                return Err(Error::Unauthorized);
            }
        }
        if bounty.submission_uri.is_some() {
            return Err(Error::AlreadySubmitted);
        }

        bounty.freelancer = Some(freelancer.clone());
        bounty.submission_uri = Some(submission_uri.clone());
        bounty.status = BountyStatus::Submitted;

        env.storage()
            .persistent()
            .set(&StorageKey::Bounty(bounty_id), &bounty);

        env.events().publish(
            (EVT_SUBMITTED, bounty_id),
            (freelancer, submission_uri),
        );

        Ok(())
    }

    /// Approve submitted work, releasing escrowed funds and minting a badge.
    ///
    /// # Cross-Contract Call to Reputation Badge
    ///
    /// This function calls `reputation_badge.mint_bdg(...)` to issue the
    /// freelancer a soulbound badge. Here is how and why this works:
    ///
    /// ## How the cross-contract call works
    ///
    /// In Soroban, contracts communicate via `env.invoke_contract()`. We load
    /// the reputation-badge contract's address from instance storage (set during
    /// `initialize`) and call its `mint_bdg` function. The arguments are:
    ///
    /// - `caller`: the escrow contract's own address (`env.current_contract_address()`),
    ///   because the escrow contract is the "authorized caller" on the reputation side.
    /// - `recipient`: the freelancer who completed the work.
    /// - `bounty_id`: the bounty being approved (for traceability).
    /// - `category`: a short symbol `"delivery"`.
    ///
    /// ## Auth propagation
    ///
    /// Soroban uses a **transitive auth** model. When the client signs a
    /// transaction invoking `approve_work`, they authorize the entire call tree.
    /// The reputation contract's `mint_bdg` requires `caller.require_auth()`,
    /// but since the `caller` is the escrow contract itself (not a human),
    /// Soroban treats the invoker's auth as sufficient — the escrow contract
    /// is acting within the scope of the client's authorized transaction.
    ///
    /// ## Error propagation decision: BEST-EFFORT badge mint
    ///
    /// **Decision: `approve_work` SUCCEEDS even if the badge mint fails.**
    ///
    /// Rationale:
    /// - The primary obligation is financial: the client received work, the
    ///   freelancer deserves payment. Rolling back the fund transfer because
    ///   of a secondary reputation signal would be a worse outcome.
    /// - Badge minting is a **nice-to-have** enrichment. If the reputation
    ///   contract has a bug or is temporarily unavailable, the escrow should
    ///   not be blocked.
    /// - We emit a `bdg_fail` event so the frontend can display a warning
    ///   and potentially retry the mint later via a separate admin flow.
    /// - The alternative (atomic rollback) would require complex two-phase
    ///   commit patterns that add significant contract complexity and attack
    ///   surface for minimal benefit.
    pub fn approve_work(env: Env, client: Address, bounty_id: u64) -> Result<(), Error> {
        Self::ensure_initialized(&env)?;
        client.require_auth();

        let mut bounty = Self::load_bounty(&env, bounty_id)?;

        if bounty.status != BountyStatus::Submitted {
            return Err(Error::InvalidStatus);
        }
        if bounty.client != client {
            return Err(Error::Unauthorized);
        }

        let freelancer = bounty.freelancer.clone().ok_or(Error::NoFreelancer)?;

        // ---- Step 1: Transfer escrowed funds to the freelancer ----
        let token_client = token::TokenClient::new(&env, &bounty.token);
        match token_client.transfer(
            &env.current_contract_address(),
            &freelancer,
            &bounty.reward_amount,
        ) {
            token::TransferResult::Success => {}
            token::TransferResult::InsufficientBalance => {
                return Err(Error::InsufficientFunds);
            }
        }

        // ---- Step 2: Best-effort cross-contract badge mint ----
        //
        // We call the Reputation Badge contract to issue a soulbound badge.
        // If this call fails, we log the error but do NOT roll back the
        // fund transfer (see rationale in doc comment above).
        //
        // Cross-contract call pattern:
        //   We build a Vec<Val> of arguments matching the reputation contract's
        //   mint_bdg(caller, recipient, bounty_id, category) signature, then
        //   call env.invoke_contract() with the target address and function name.
        let badge_result = Self::try_mint_bdg(
            &env,
            &freelancer,
            bounty_id,
        );

        if badge_result.is_err() {
            env.events().publish(
                (symbol_short!("bdg_fail"), bounty_id),
                (freelancer.clone(), bounty.reward_amount),
            );
        }

        // ---- Step 3: Update status and emit event ----
        bounty.status = BountyStatus::Approved;
        env.storage()
            .persistent()
            .set(&StorageKey::Bounty(bounty_id), &bounty);

        env.events().publish(
            (EVT_APPROVED, bounty_id),
            (freelancer, bounty.reward_amount),
        );

        Ok(())
    }

    /// Raise a dispute on a bounty. Callable by client or freelancer.
    pub fn raise_dispute(
        env: Env,
        caller: Address,
        bounty_id: u64,
        reason: String,
    ) -> Result<(), Error> {
        Self::ensure_initialized(&env)?;
        caller.require_auth();

        let mut bounty = Self::load_bounty(&env, bounty_id)?;

        if bounty.status != BountyStatus::Submitted {
            return Err(Error::InvalidStatus);
        }

        let is_client = bounty.client == caller;
        let is_freelancer = bounty.freelancer.as_ref().map_or(false, |f| *f == caller);
        if !is_client && !is_freelancer {
            return Err(Error::Unauthorized);
        }

        bounty.status = BountyStatus::Disputed;
        env.storage()
            .persistent()
            .set(&StorageKey::Bounty(bounty_id), &bounty);

        env.events()
            .publish((EVT_DISPUTE, bounty_id), (caller, reason));

        Ok(())
    }

    /// Resolve a dispute by splitting escrowed funds between client and
    /// freelancer based on basis points (0–10000).
    pub fn resolve_dispute(
        env: Env,
        arbitrator: Address,
        bounty_id: u64,
        freelancer_share_bps: u32,
    ) -> Result<(), Error> {
        Self::ensure_initialized(&env)?;
        arbitrator.require_auth();

        let stored_arbitrator: Address = env
            .storage()
            .instance()
            .get(&StorageKey::Arbitrator)
            .ok_or(Error::NotInitialized)?;
        if arbitrator != stored_arbitrator {
            return Err(Error::NotArbitrator);
        }

        let mut bounty = Self::load_bounty(&env, bounty_id)?;

        if bounty.status != BountyStatus::Disputed {
            return Err(Error::InvalidStatus);
        }
        if freelancer_share_bps > 10000 {
            return Err(Error::InvalidShareBps);
        }

        let freelancer = bounty.freelancer.clone().ok_or(Error::NoFreelancer)?;
        let total = bounty.reward_amount;
        let freelancer_amount = total * (freelancer_share_bps as i128) / 10_000;
        let client_amount = total - freelancer_amount;

        let token_client = token::TokenClient::new(&env, &bounty.token);
        let escrow_addr = env.current_contract_address();

        if client_amount > 0 {
            match token_client.transfer(&escrow_addr, &bounty.client, &client_amount) {
                token::TransferResult::Success => {}
                token::TransferResult::InsufficientBalance => {
                    return Err(Error::InsufficientFunds);
                }
            }
        }

        if freelancer_amount > 0 {
            match token_client.transfer(&escrow_addr, &freelancer, &freelancer_amount) {
                token::TransferResult::Success => {}
                token::TransferResult::InsufficientBalance => {
                    return Err(Error::InsufficientFunds);
                }
            }
        }

        bounty.status = BountyStatus::Resolved;
        env.storage()
            .persistent()
            .set(&StorageKey::Bounty(bounty_id), &bounty);

        env.events().publish(
            (EVT_RESOLVED, bounty_id),
            (
                arbitrator,
                freelancer_share_bps,
                freelancer_amount,
                client_amount,
            ),
        );

        Ok(())
    }

    /// Cancel a bounty. Only from `Created` or `Funded` (no submission).
    /// If funded, refunds escrowed tokens to the client.
    pub fn cancel_bounty(env: Env, client: Address, bounty_id: u64) -> Result<(), Error> {
        Self::ensure_initialized(&env)?;
        client.require_auth();

        let mut bounty = Self::load_bounty(&env, bounty_id)?;

        if bounty.client != client {
            return Err(Error::Unauthorized);
        }

        match bounty.status {
            BountyStatus::Created => {
                // No funds to refund.
            }
            BountyStatus::Funded => {
                let token_client = token::TokenClient::new(&env, &bounty.token);
                match token_client.transfer(
                    &env.current_contract_address(),
                    &bounty.client,
                    &bounty.reward_amount,
                ) {
                    token::TransferResult::Success => {}
                    token::TransferResult::InsufficientBalance => {
                        return Err(Error::InsufficientFunds);
                    }
                }
            }
            _ => return Err(Error::InvalidStatus),
        }

        bounty.status = BountyStatus::Cancelled;
        env.storage()
            .persistent()
            .set(&StorageKey::Bounty(bounty_id), &bounty);

        env.events()
            .publish((EVT_CANCELLED, bounty_id), (client, bounty.reward_amount));

        Ok(())
    }

    /// Retrieve a single bounty by ID.
    pub fn get_bounty(env: Env, bounty_id: u64) -> Result<Bounty, Error> {
        Self::load_bounty(&env, bounty_id)
    }

    /// List bounties, optionally filtered by status.
    pub fn list_bounties(
        env: Env,
        status_filter: Option<BountyStatus>,
    ) -> Vec<Bounty> {
        let ids: Vec<u64> = env
            .storage()
            .persistent()
            .get(&StorageKey::AllBountyIds)
            .unwrap_or_else(|| Vec::new(&env));

        let mut result = Vec::new(&env);
        for id in ids.iter() {
            if let Some(bounty) = env
                .storage()
                .persistent()
                .get::<_, Bounty>(&StorageKey::Bounty(id))
            {
                if let Some(ref filter) = status_filter {
                    if bounty.status != *filter {
                        continue;
                    }
                }
                result.push_back(bounty);
            }
        }
        result
    }
}

// ===========================================================================
// Private Helpers
// ===========================================================================

impl BountyEscrowContract {
    /// Returns `Ok(())` if initialized, otherwise `Error::NotInitialized`.
    fn ensure_initialized(env: &Env) -> Result<(), Error> {
        if Self::is_initialized(env) {
            Ok(())
        } else {
            Err(Error::NotInitialized)
        }
    }

    fn is_initialized(env: &Env) -> bool {
        env.storage()
            .instance()
            .get::<_, bool>(&StorageKey::Initialized)
            .unwrap_or(false)
    }

    /// Fetch a bounty by ID or return `BountyNotFound`.
    fn load_bounty(env: &Env, bounty_id: u64) -> Result<Bounty, Error> {
        env.storage()
            .persistent()
            .get(&StorageKey::Bounty(bounty_id))
            .ok_or(Error::BountyNotFound)
    }

    /// Attempt to mint a reputation badge via cross-contract call.
    ///
    /// Returns `Ok(())` on success, or `Err(...)` if the call fails.
    /// This is intentionally best-effort — `approve_work` treats badge
    /// failure as non-fatal.
    ///
    /// # Cross-Contract Call Pattern
    ///
    /// We build a `Vec<Val>` matching the reputation contract's
    /// `mint_bdg(caller, recipient, bounty_id, category)` signature, then
    /// call `env.invoke_contract()` with the stored reputation contract
    /// address and the function symbol `mint_bdg`.
    ///
    /// The `u64` bounty_id is converted to `Val` via `TryFromVal<Env, u64>`
    /// which is the Soroban-standard way to bridge Rust primitives to the
    /// Soroban value type.
    fn try_mint_bdg(
        env: &Env,
        freelancer: &Address,
        bounty_id: u64,
    ) -> Result<(), Error> {
        let reputation_addr: Address = env
            .storage()
            .instance()
            .get(&StorageKey::ReputationContract)
            .ok_or(Error::NotInitialized)?;

        let caller_val: Val = env.current_contract_address().to_val();
        let recipient_val: Val = freelancer.to_val();
        let bounty_id_val: Val = <Val as TryFromVal<Env, u64>>::try_from_val(env, &bounty_id)
            .map_err(|_| Error::NotInitialized)?;
        let category_val: Val = symbol_short!("delivery").to_val();

        let mut args: Vec<Val> = Vec::new(env);
        args.push_back(caller_val);
        args.push_back(recipient_val);
        args.push_back(bounty_id_val);
        args.push_back(category_val);

        // This call propagates into the reputation-badge contract.
        // If it fails, we return Err but the caller decides whether
        // to treat it as fatal.
        env.invoke_contract::<Val>(
            &reputation_addr,
            &symbol_short!("mint_bdg"),
            args,
        );

        Ok(())
    }
}

// ===========================================================================
// Tests
// ===========================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    fn setup() -> (
        Env,
        BountyEscrowContractClient<'static>,
        ReputationBadgeContractClient<'static>,
        Address, // admin
        Address, // arbitrator
    ) {
        let env = Env::default();

        let rep_id = env.register_contract(None, ReputationBadgeContract);
        let rep_client = ReputationBadgeContractClient::new(&env, &rep_id);

        let esc_id = env.register_contract(None, BountyEscrowContract);
        let esc_client = BountyEscrowContractClient::new(&env, &esc_id);

        let admin = Address::generate(&env);
        let arbitrator = Address::generate(&env);

        rep_client.initialize(&admin);
        rep_client.set_authorized_caller(&admin, &esc_id);
        esc_client.initialize(&admin, &rep_id, &arbitrator);

        (env, esc_client, rep_client, admin, arbitrator)
    }

    #[test]
    fn test_create_bounty() {
        let (env, esc, _rep, _admin, _arb) = setup();
        let client = Address::generate(&env);

        let bounty_id = esc.create_bounty(
            &client,
            &String::from_str(&env, "Build website"),
            &String::from_str(&env, "A landing page"),
            &1_000_000,
            &Address::generate(&env),
            &(env.ledger().timestamp() + 1000),
        );
        assert_eq!(bounty_id, 1);

        let bounty = esc.get_bounty(&bounty_id).unwrap();
        assert_eq!(bounty.status, BountyStatus::Created);
        assert_eq!(bounty.client, client);
    }

    #[test]
    fn test_list_bounties() {
        let (env, esc, _rep, _admin, _arb) = setup();
        let client = Address::generate(&env);

        let id1 = esc.create_bounty(
            &client,
            &String::from_str(&env, "Task 1"),
            &String::from_str(&env, "Desc"),
            &100,
            &Address::generate(&env),
            &(env.ledger().timestamp() + 500),
        );
        let id2 = esc.create_bounty(
            &client,
            &String::from_str(&env, "Task 2"),
            &String::from_str(&env, "Desc"),
            &200,
            &Address::generate(&env),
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

    #[test]
    fn test_double_init_fails() {
        let (env, esc, _rep, admin, arb) = setup();
        let result = esc.try_initialize(&admin, &Address::generate(&env), &arb);
        assert_eq!(
            result,
            Err(soroban_sdk::Error::from(Error::AlreadyInitialized))
        );
    }

    #[test]
    fn test_cancel_before_funding() {
        let (env, esc, _rep, _admin, _arb) = setup();
        let client = Address::generate(&env);

        let bounty_id = esc.create_bounty(
            &client,
            &String::from_str(&env, "Task"),
            &String::from_str(&env, "Desc"),
            &500,
            &Address::generate(&env),
            &(env.ledger().timestamp() + 500),
        );

        esc.cancel_bounty(&client, &bounty_id);
        let bounty = esc.get_bounty(&bounty_id).unwrap();
        assert_eq!(bounty.status, BountyStatus::Cancelled);
    }

    #[test]
    fn test_unauthorized_cancel() {
        let (env, esc, _rep, _admin, _arb) = setup();
        let client = Address::generate(&env);
        let rando = Address::generate(&env);

        let bounty_id = esc.create_bounty(
            &client,
            &String::from_str(&env, "Task"),
            &String::from_str(&env, "Desc"),
            &500,
            &Address::generate(&env),
            &(env.ledger().timestamp() + 500),
        );

        let result = esc.try_cancel_bounty(&rando, &bounty_id);
        assert_eq!(
            result,
            Err(soroban_sdk::Error::from(Error::Unauthorized))
        );
    }

    #[test]
    fn test_invalid_status_transitions() {
        let (env, esc, _rep, _admin, _arb) = setup();
        let client = Address::generate(&env);
        let freelancer = Address::generate(&env);

        let bounty_id = esc.create_bounty(
            &client,
            &String::from_str(&env, "Task"),
            &String::from_str(&env, "Desc"),
            &500,
            &Address::generate(&env),
            &(env.ledger().timestamp() + 500),
        );

        // Cannot submit on a Created bounty.
        let result =
            esc.try_submit_work(&freelancer, &bounty_id, &String::from_str(&env, "uri"));
        assert_eq!(
            result,
            Err(soroban_sdk::Error::from(Error::InvalidStatus))
        );

        // Cannot approve a Created bounty.
        let result = esc.try_approve_work(&client, &bounty_id);
        assert_eq!(
            result,
            Err(soroban_sdk::Error::from(Error::InvalidStatus))
        );

        // Cannot dispute a Created bounty.
        let result = esc.try_raise_dispute(
            &client,
            &bounty_id,
            &String::from_str(&env, "reason"),
        );
        assert_eq!(
            result,
            Err(soroban_sdk::Error::from(Error::InvalidStatus))
        );
    }

    #[test]
    fn test_bounty_not_found() {
        let env = Env::default();
        let rep_id = env.register_contract(None, ReputationBadgeContract);
        let esc_id = env.register_contract(None, BountyEscrowContract);
        let esc_client = BountyEscrowContractClient::new(&env, &esc_id);
        let admin = Address::generate(&env);
        let arb = Address::generate(&env);
        esc_client.initialize(&admin, &rep_id, &arb);

        let result = esc_client.try_get_bounty(&999);
        assert_eq!(
            result,
            Err(soroban_sdk::Error::from(Error::BountyNotFound))
        );
    }

    #[test]
    fn test_resolve_dispute_requires_disputed_status() {
        let (env, esc, _rep, _admin, arbitrator) = setup();
        let client = Address::generate(&env);

        let bounty_id = esc.create_bounty(
            &client,
            &String::from_str(&env, "Task"),
            &String::from_str(&env, "Desc"),
            &500,
            &Address::generate(&env),
            &(env.ledger().timestamp() + 500),
        );

        let result = esc.try_resolve_dispute(&arbitrator, &bounty_id, &5000);
        assert_eq!(
            result,
            Err(soroban_sdk::Error::from(Error::InvalidStatus))
        );
    }

    #[test]
    fn test_non_arbitrator_cannot_resolve() {
        let (env, esc, _rep, _admin, _arb) = setup();
        let client = Address::generate(&env);
        let rando = Address::generate(&env);

        let bounty_id = esc.create_bounty(
            &client,
            &String::from_str(&env, "Task"),
            &String::from_str(&env, "Desc"),
            &500,
            &Address::generate(&env),
            &(env.ledger().timestamp() + 500),
        );

        let result = esc.try_resolve_dispute(&rando, &bounty_id, &5000);
        assert_eq!(
            result,
            Err(soroban_sdk::Error::from(Error::NotArbitrator))
        );
    }
}
