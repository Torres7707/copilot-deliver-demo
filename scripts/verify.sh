#!/usr/bin/env bash
set -euo pipefail

# Verification gate wrapper for copilot-deliver.
#
# copilot-deliver is NOT published to npm, so `npx copilot-deliver` cannot resolve it. This repo
# builds the CLI from a pinned commit (d2213a8) into a gitignored `.tools/copilot-deliver` via
# scripts/ensure-copilot-deliver.mjs, and scripts/copilot-deliver.mjs forwards to that real binary.
#
# Pass optional flags through to verify, for example:
#   ./scripts/verify.sh --canary

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

node scripts/copilot-deliver.mjs audit
node scripts/copilot-deliver.mjs verify "$@"
