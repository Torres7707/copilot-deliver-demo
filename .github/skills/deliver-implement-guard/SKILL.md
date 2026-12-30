---
name: deliver-implement-guard
description: Implement features with outer AC acceptance tests, inner vertical-slice TDD, strict anti-cheat boundaries, and a 3-round circuit breaker.
---

# Guarded Implementation & Repair Loop

Use this skill after Stage 0 reports `clear` and the contract is frozen.

## Outer & Inner Loop
1. **Outer acceptance tests (`AC-1..N`)**: Write failing acceptance tests covering every `AC-N` requirement before changing production code. Confirm each test fails for the right behavioral reason, then record:
   `copilot-deliver checkpoint --run <runId> --stage 1 --status done --summary "<tests added>"`
2. **Inner vertical-slice TDD**: Implement one slice at a time (one failing test, minimal production code to pass, keep changes narrow). Do not batch speculative abstractions.
3. **Verification gate**: Run `copilot-deliver verify`, `copilot-deliver audit`, and `./scripts/verify.sh` after completing the slices.
4. **Checkpoint completion or failure**:
   - On green checks: `copilot-deliver checkpoint --run <runId> --stage 2 --status done --summary "<summary>"`
   - On failure: `copilot-deliver checkpoint --run <runId> --stage 2 --status failed --error "<output>" --spec <specPath>`
   - On frozen contract conflict: `copilot-deliver checkpoint --run <runId> --stage 2 --status contract_conflict --reason "<reason>" --spec <specPath>`

## Forbidden Mutations
- Never modify frozen specs (`docs/specs/**`), API schemas (`schemas/**`), or generated contract artifacts by hand.
- Never alter existing acceptance tests, weaken assertions, or add `.skip`, `.only`, or `.todo`.
- Never edit `.copilot-deliver.json`, `scripts/verify.sh`, `.github/**`, lint rules, or `tsconfig*.json` to make failing gates pass.
- Never read, log, or commit `.env*` files or secrets.

## 3-Round Circuit Breaker
- The `checkpoint` CLI tracks normalized SHA-256 error fingerprints across failed rounds.
- When the same normalized error repeats `maxRepairRounds` times (default **3**) or a `contract_conflict` occurs, `checkpoint` writes `BLOCKED.md` at the repo root and exits with code **`3`**.
- Stop immediately when exit code `3` is returned and surface `BLOCKED.md` for human review.
