---
name: deliver
description: Run the copilot-deliver Stage 0 to Stage 3 delivery workflow for a spec file (e.g. docs/specs/order-export.md) inside VS Code Agent UI, then hand off to deliver-verifier.
argument-hint: "docs/specs/<spec>.md"
---

# Copilot Deliver (`/deliver`)

Start the delivery workflow for the spec path or feature request provided by the user (arguments: `$ARGUMENTS`).
If `$ARGUMENTS` is empty, default to `docs/specs/order-export.md` (the pre-seeded unimplemented export spec) unless the user named another spec in their message.

## CLI invocation in the integrated terminal
Define once at the start of the run which command prefix works in this workspace:
- If `node_modules/.bin/copilot-deliver` exists, use `node_modules/.bin/copilot-deliver`;
- Otherwise run `node scripts/ensure-copilot-deliver.mjs` once (if present) and use `node scripts/copilot-deliver.mjs`.
In the steps below, `<CD>` stands for that prefix. Also run the repo's own gate scripts where present (`node scripts/audit-gate.mjs` if present, or `<CD> audit`).

## Stage 0: Spec Disambiguation
1. Read the target spec file and follow `.github/skills/deliver-spec-seams/SKILL.md`.
2. Generate a short run ID (for example `feat-YYYYMMDD`) and record Stage 0 status in the integrated terminal:
   `<CD> checkpoint --run <runId> --stage 0 --status clear --summary "<summary>" --spec <specPath>`
3. Ask the user ONLY if there is a genuine blocking ambiguity or frozen-contract conflict.

## Stage 1: Failing Acceptance Tests
1. Follow `.github/skills/deliver-implement-guard/SKILL.md` to write failing tests annotated with every `AC-N` ID.
2. Record completion in the integrated terminal:
   `<CD> checkpoint --run <runId> --stage 1 --status done --summary "<tests added>" --spec <specPath>`

## Stage 2: Guarded Implementation & Repair Loop
1. Implement minimal production code to satisfy every acceptance criterion without weakening tests or touching protected paths.
2. Run the standalone gates in the integrated terminal:
   - `<CD> verify`
   - audit via `node scripts/audit-gate.mjs` (if present) or `<CD> audit --base origin/main`
   - `<CD> checkpoint --run <runId> --stage 2 --status done --summary "gates green" --spec <specPath>`
   If a gate fails, record `--status failed --reason "<error>"` with the same `--run` id; stop immediately on exit code `3` (3 identical errors) and show the generated `BLOCKED.md` instead of looping further.

## Stage 3: Evidence & Independent Verifier Handoff
1. Ensure Playwright has produced `.copilot-deliver/evidence/playwright-raw.json` via the configured reporter (run `pnpm test:e2e` if needed), then run in the integrated terminal:
   `<CD> evidence --spec <specPath>`
2. Confirm every acceptance criterion is `VERIFIED` (failed=0, unverified=0) and summarize the AC ↔ Test ↔ Screenshot table.
3. **Handoff (version-compatible)**: Prefer calling the `request_agent_handoff` tool to offer the user a one-click handoff with:
   - `label`: `Hand off to read-only deliver-verifier`
   - `agent`: `deliver-verifier`
   - `prompt`: `Review the diff, .copilot-deliver/evidence/ manifest, and every acceptance criterion in strictly read-only mode following .github/skills/deliver-pr-verifier/SKILL.md. Report VERIFIED or UNVERIFIED with concrete findings.`
   If `request_agent_handoff` is not available in this VS Code version, ask the user to click the Handoff button or switch to the `deliver-verifier` agent in the Agent picker and paste that review prompt.
