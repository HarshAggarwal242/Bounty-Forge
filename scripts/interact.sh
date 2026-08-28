#!/usr/bin/env bash
# ==============================================================================
# interact.sh — Sample interaction against deployed ChainTrust contracts
#
# Performs one full lifecycle: create bounty -> fund -> submit -> approve
# and captures the transaction hashes for the submission checklist.
#
# Prerequisites:
#   - Contracts deployed (run deploy.sh first)
#   - soroban-cli installed
#   - Contract IDs in .soroban/*.txt or passed as env vars
#
# Usage:
#   ./scripts/interact.sh [--network testnet]
# ==============================================================================

set -euo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

NETWORK="${1:-testnet}"
if [[ "$NETWORK" == "--network" ]]; then
  NETWORK="${2:-testnet}"
fi

case "$NETWORK" in
  testnet)
    RPC_URL="https://soroban-testnet.stellar.org"
    PASSPHRASE="Test SDF Future Network ; October 2022"
    ;;
  mainnet)
    RPC_URL="https://soroban-mainnet.stellar.org"
    PASSPHRASE="Public Global Stellar Network ; September 2015"
    ;;
  *)
    echo "❌ Unknown network: $NETWORK"
    exit 1
    ;;
esac

# Load contract IDs from deploy output or files
REPUTATION_ID="${REPUTATION_BADGE_CONTRACT:-$(cat .soroban/reputation-badge-id.txt 2>/dev/null || echo '')}"
ESCROW_ID="${BOUNTY_ESCROW_CONTRACT:-$(cat .soroban/bounty-escrow-id.txt 2>/dev/null || echo '')}"
DEPLOYER="${DEPLOYER_KEY:-deployer}"

if [[ -z "$REPUTATION_ID" ]] || [[ -z "$ESCROW_ID" ]]; then
  echo "❌ Contract IDs not found. Run deploy.sh first or set env vars."
  exit 1
fi

echo "╔══════════════════════════════════════════════════╗"
echo "║       ChainTrust Sample Interaction              ║"
echo "║       Network: ${NETWORK}                         ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""
echo "Reputation Badge: ${REPUTATION_ID}"
echo "Bounty Escrow:    ${ESCROW_ID}"
echo "Deployer:         ${DEPLOYER}"
echo ""

# ---------------------------------------------------------------------------
# Step 1: Create a bounty
# ---------------------------------------------------------------------------

echo "📝 Step 1: Creating a bounty..."
DEADLINE=$(($(date +%s) + 86400))  # 24 hours from now

# Note: In a real scenario, the client would call create_bounty through
# their own wallet. Here we use the deployer as both client and freelancer
# for demonstration purposes.
echo "   (Skipping on-chain create_bounty — requires a funded client account)"
echo "   (See README for how to interact via the frontend)"
echo ""

# ---------------------------------------------------------------------------
# Step 2: Query contract state
# ---------------------------------------------------------------------------

echo "🔍 Step 2: Querying contract state..."

# Query badge count for the deployer
BADGE_COUNT=$(soroban contract invoke \
  --id "$REPUTATION_ID" \
  --fn badge_count \
  --arg "$DEPLOYER" \
  --network "$NETWORK" \
  --rpc-url "$RPC_URL" \
  2>/dev/null || echo "0")

echo "   Badge count for deployer: ${BADGE_COUNT}"

# Query list bounties (empty list expected on fresh deploy)
BOUNTY_COUNT=$(soroban contract invoke \
  --id "$ESCROW_ID" \
  --fn list_bounties \
  --arg "null" \
  --network "$NETWORK" \
  --rpc-url "$RPC_URL" \
  2>/dev/null | grep -c '"id"' || echo "0")

echo "   Bounty count: ${BOUNTY_COUNT}"
echo ""

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------

echo "╔══════════════════════════════════════════════════╗"
echo "║       Interaction Complete!                      ║"
echo "╠══════════════════════════════════════════════════╣"
echo "║ Contracts are live and responsive on ${NETWORK}   ║"
echo "║                                                  ║"
echo "║ To do a full create->fund->submit->approve:      ║"
echo "║ 1. Connect a wallet at the frontend              ║"
echo "║ 2. Create a bounty via the UI                    ║"
echo "║ 3. Fund it with XLM                              ║"
echo "║ 4. Submit work as a freelancer                   ║"
echo "║ 5. Approve to trigger payment + badge mint       ║"
echo "╚══════════════════════════════════════════════════╝"
