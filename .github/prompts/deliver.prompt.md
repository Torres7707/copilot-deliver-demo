---
agent: deliver
mode: agent
description: Start the copilot-deliver Stage 0 to Stage 3 workflow for a spec file or feature request.
---

Execute the `copilot-deliver` pipeline using the `deliver` agent for the requested specification path or task.

- Start at Stage 0 (`deliver-spec-seams`) and escalate only on genuine blockers.
- Use `./node_modules/.bin/copilot-deliver` (fall back to `pnpm exec copilot-deliver`) for `verify`,
  `checkpoint` and `evidence`, and run `node scripts/audit-gate.mjs` as the single audit entry point
  (stopping immediately on exit code `3` and surfacing `BLOCKED.md`). Governance findings printed by
  the audit gate are CODEOWNERS review items, not anti-cheat violations, and must not stall Stage 3.
- Commit the delivery on a dedicated branch before generating the evidence, so the manifest binds the
  real commit SHA; never push to `main` yourself.
- After deterministic checks and evidence pass, hand off to `deliver-verifier` for independent
  read-only review: prefer the `request_agent_handoff` tool, and fall back to asking the user to click
  the handoff button or to switch to the `deliver-verifier` agent in the Agent picker.
