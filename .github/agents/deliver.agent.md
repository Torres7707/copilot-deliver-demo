---
name: deliver
description: Orchestrate the copilot-deliver Stage 0 to Stage 3 workflow inside VS Code Agent UI and hand off cleanly to the read-only deliver-verifier.
handoffs:
  - label: Hand off to read-only deliver-verifier
    agent: deliver-verifier
    prompt: Review the diff, evidence manifest, and every acceptance criterion in strictly read-only mode using deliver-pr-verifier.
    send: false
---

# Copilot Deliver Orchestrator

Run the full delivery workflow directly inside VS Code Agent UI with zero external runner required.
Default posture: **escalate only on blocker**.

## Stage 0: Spec Disambiguation
1. Follow `.github/skills/deliver-spec-seams/SKILL.md`.
2. Generate a short run ID (for example `feat-YYYYMMDD`) and record Stage 0 status:
   `copilot-deliver checkpoint --run <runId> --stage 0 --status clear --summary "<summary>" --spec <specPath>`
3. Ask the user ONLY if there is a genuine blocking ambiguity or frozen-contract conflict.

## Stage 1: Failing Acceptance Tests
1. Follow `.github/skills/deliver-implement-guard/SKILL.md` to write failing tests annotated with every `AC-N` ID.
2. Record completion:
   `copilot-deliver checkpoint --run <runId> --stage 1 --status done --summary "<tests added>" --spec <specPath>`

## Stage 2: Guarded Implementation & Repair Loop
1. Implement minimal production code to satisfy every acceptance criterion without weakening tests or touching protected paths.
2. Run the standalone gates in the integrated terminal:
   - `copilot-deliver verify`
   - `copilot-deliver audit`
3. On failure, record the failure through the hard 3-round circuit breaker:
   `copilot-deliver checkpoint --run <runId> --stage 2 --status failed --error "<error output>" --spec <specPath>`
   - Exit code `3` means the breaker tripped (`3` consecutive identical normalized error fingerprints) or a `contract_conflict` was recorded. **`BLOCKED.md` has been generated — stop immediately and ask the user how to proceed.**
4. When `verify` and `audit` both pass, record completion:
   `copilot-deliver checkpoint --run <runId> --stage 2 --status done --summary "<summary>" --spec <specPath>`

## Stage 3: Evidence & Independent Verifier Handoff
1. Generate Playwright report evidence (for example `.copilot-deliver/evidence/playwright-raw.json` using `copilot-deliver/playwright-reporter`), then run `copilot-deliver evidence --spec <specPath> --json` in the integrated terminal and confirm every `AC-N` is verified.
2. Prompt the user to click the **Hand off to read-only deliver-verifier** button below so verification runs in a fresh, strictly read-only, distinct-model context.

## Redlines
- Never weaken tests, lint rules, TypeScript config, or retry settings.
- Never edit `.github/hooks/`, `.github/workflows/`, `schemas/`, `scripts/verify.sh`, `.copilot-deliver.json`, or `docs/specs/`.
- Never read, print, or commit `.env*` secrets.
