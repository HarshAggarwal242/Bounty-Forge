#!/usr/bin/env bash
# ==============================================================================
# deploy.sh — Deploy ChainTrust contracts to Soroban testnet
#
# Prerequisites:
#   - soroban-cli installed (cargo install --locked soroban-cli)
#   - A funded deployer identity (soroban keys generate deployer && soroban keys fund deployer)
#   - WASM files built (cargo build --target wasm32-unknown-unknown --release)
#
# Usage:
#   ./scripts/deploy.sh [--network testnet|mainnet]
#
# Outputs:
#   - Contract IDs printed to stdout
#   - deploy-output.txt artifact for CI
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
    echo "❌ Unknown network: $NETWORK (use testnet or mainnet)"
    exit 1
    ;;
esac

WASM_DIR="target/wasm32-unknown-unknown/release"
REPUTATION_WASM="${WASM_DIR}/reputation_badge.wasm"
ESCROW_WASM="${WASM_DIR}/bounty_escrow.wasm"

echo "╔══════════════════════════════════════════════════╗"
echo "║       ChainTrust Contract Deployment             ║"
echo "║       Network: ${NETWORK}                         ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""

# ---------------------------------------------------------------------------
# Step 0: Verify prerequisites
# ---------------------------------------------------------------------------

if ! command -v soroban &>/dev/null; then
  echo "❌ soroban-cli not found. Install with: cargo install --locked soroban-cli"
  exit 1
fi

if [[ ! -f "$REPUTATION_WASM" ]]; then
  echo "📦 Building contracts..."
  cargo build --target wasm32-unknown-unknown --release
fi

if [[ ! -f "$REPUTATION_WASM" ]] || [[ ! -f "$ESCROW_WASM" ]]; then
  echo "❌ WASM files not found at ${WASM_DIR}/"
  exit 1
fi

echo "✅ WASM files found"
echo ""

# ---------------------------------------------------------------------------
# Step 1: Deploy Reputation Badge Contract
# ---------------------------------------------------------------------------

echo "🚀 Deploying Reputation Badge contract..."
REPUTATION_ID=$(soroban contract deploy \
  --wasm "$REPUTATION_WASM" \
  --network "$NETWORK" \
  --rpc-url "$RPC_URL" \
  --contract-id-file .soroban/reputation-badge-id.txt)

echo "   ✅ Reputation Badge deployed: ${REPUTATION_ID}"
echo ""

# ---------------------------------------------------------------------------
# Step 2: Deploy Bounty Escrow Contract
# ---------------------------------------------------------------------------

echo "🚀 Deploying Bounty Escrow contract..."
ESCROW_ID=$(soroban contract deploy \
  --wasm "$ESCROW_WASM" \
  --network "$NETWORK" \
  --rpc-url "$RPC_URL" \
  --contract-id-file .soroban/bounty-escrow-id.txt)

echo "   ✅ Bounty Escrow deployed: ${ESCROW_ID}"
echo ""

# ---------------------------------------------------------------------------
# Step 3: Initialize Reputation Badge contract
# ---------------------------------------------------------------------------

echo "🔧 Initializing Reputation Badge contract..."
DEPLOYER=$(soroban keys ls --deployer 2>/dev/null | head -1 || echo "deployer")

soroban contract invoke \
  --id "$REPUTATION_ID" \
  --fn initialize \
  --arg "$DEPLOYER" \
  --network "$NETWORK" \
  --rpc-url "$RPC_URL"

echo "   ✅ Reputation Badge initialized (admin: ${DEPLOYER})"
echo ""

# ---------------------------------------------------------------------------
# Step 4: Set authorized caller on Reputation Badge
# ---------------------------------------------------------------------------

echo "🔧 Setting Bounty Escrow as authorized badge minter..."
soroban contract invoke \
  --id "$REPUTATION_ID" \
  --fn set_authorized_caller \
  --arg "$DEPLOYER" \
  --arg "$ESCROW_ID" \
  --network "$NETWORK" \
  --rpc-url "$RPC_URL"

echo "   ✅ Authorized caller set to: ${ESCROW_ID}"
echo ""

# ---------------------------------------------------------------------------
# Step 5: Initialize Bounty Escrow contract
# ---------------------------------------------------------------------------

echo "🔧 Initializing Bounty Escrow contract..."
soroban contract invoke \
  --id "$ESCROW_ID" \
  --fn initialize \
  --arg "$DEPLOYER" \
  --arg "$REPUTATION_ID" \
  --arg "$DEPLOYER" \
  --network "$NETWORK" \
  --rpc-url "$RPC_URL"

echo "   ✅ Bounty Escrow initialized"
echo ""

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------

echo "╔══════════════════════════════════════════════════╗"
echo "║            Deployment Complete!                  ║"
echo "╠══════════════════════════════════════════════════╣"
echo "║ Network:       ${NETWORK}"
echo "║ Deployer:      ${DEPLOYER}"
echo "║                                                  ║"
echo "║ Reputation Badge Contract:                       ║"
echo "║   ${REPUTATION_ID}"
echo "║                                                  ║"
echo "║ Bounty Escrow Contract:                          ║"
echo "║   ${ESCROW_ID}"
echo "╚══════════════════════════════════════════════════╝"
echo ""
echo "📋 Copy these into your frontend .env.local:"
echo ""
echo "NEXT_PUBLIC_SOROBAN_RPC_URL=${RPC_URL}"
echo "NEXT_PUBLIC_STELLAR_NETWORK=${PASSPHRASE}"
echo "NEXT_PUBLIC_NETWORK_NAME=${NETWORK}"
echo "NEXT_PUBLIC_BOUNTY_ESCROW_CONTRACT=${ESCROW_ID}"
echo "NEXT_PUBLIC_REPUTATION_BADGE_CONTRACT=${REPUTATION_ID}"
echo ""

# Export for CI
echo "REPUTATION_BADGE_CONTRACT=${REPUTATION_ID}"
echo "BOUNTY_ESCROW_CONTRACT=${ESCROW_ID}"
echo "DEPLOYER=${DEPLOYER}"
