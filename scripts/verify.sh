#!/usr/bin/env bash
set -euo pipefail

# Verification gate wrapper for copilot-deliver v0.1.2.
#
# The CLI is a pinned git devDependency (github:Torres7707/copilot-deliver#ac2b96e546a3162cf51cc40d9d4ef83085b92f0f).
# Upstream v0.1.2 ships a prepare script, so the dependency builds ITSELF during `pnpm install`
# and there is no .tools clone+build step any more. The local binary is resolved first, exactly
# like upstream v0.1.2 generates it.
#
# Pass optional flags through to verify, for example:
#   ./scripts/verify.sh --canary

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

run_copilot_deliver() {
  if [ -x "./node_modules/.bin/copilot-deliver" ]; then
    ./node_modules/.bin/copilot-deliver "$@"
  elif command -v pnpm >/dev/null 2>&1 && pnpm exec copilot-deliver --version </dev/null >/dev/null 2>&1; then
    pnpm exec copilot-deliver "$@"
  elif command -v npx >/dev/null 2>&1 && npx --no-install copilot-deliver --version </dev/null >/dev/null 2>&1; then
    npx --no-install copilot-deliver "$@"
  elif command -v copilot-deliver >/dev/null 2>&1; then
    copilot-deliver "$@"
  else
    echo "Error: copilot-deliver executable not found. Install it as a devDependency (npm/pnpm/yarn add -D copilot-deliver or github:Torres7707/copilot-deliver) or globally on PATH." >&2
    return 127
  fi
}

run_copilot_deliver audit
run_copilot_deliver verify "$@"
