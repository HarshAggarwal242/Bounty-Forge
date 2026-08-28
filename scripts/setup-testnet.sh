#!/usr/bin/env bash
# ==============================================================================
# setup-testnet.sh — One-time testnet setup for ChainTrust development
#
# Usage:
#   ./scripts/setup-testnet.sh
# ==============================================================================

set -euo pipefail

echo "🔧 Setting up Stellar Testnet for ChainTrust..."
echo ""

# Add testnet network
echo "📡 Adding testnet network..."
soroban network add testnet \
  --rpc-url https://soroban-testnet.stellar.org \
  --passphrase "Test SDF Future Network ; October 2022" \
  2>/dev/null || echo "   (testnet already configured)"

# Generate deployer identity if not exists
if ! soroban keys ls --deployer 2>/dev/null | grep -q "deployer"; then
  echo "🔑 Generating deployer identity..."
  soroban keys generate deployer
else
  echo "🔑 Deployer identity already exists"
fi

# Fund the deployer on testnet
echo "💰 Funding deployer on testnet..."
soroban keys fund deployer --network testnet 2>/dev/null || echo "   (may need to wait for funding)"

echo ""
echo "✅ Testnet setup complete!"
echo ""
echo "Next steps:"
echo "  1. cargo build --target wasm32-unknown-unknown --release"
echo "  2. ./scripts/deploy.sh --network testnet"
echo "  3. ./scripts/interact.sh --network testnet"
