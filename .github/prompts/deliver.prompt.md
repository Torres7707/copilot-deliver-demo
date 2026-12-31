---
agent: deliver
mode: agent
description: Start the copilot-deliver Stage 0 to Stage 3 workflow for a spec file or feature request.
---

Execute the `copilot-deliver` pipeline using the `deliver` agent for the requested specification path or task.

- Run the `deliver` custom agent in normal interactive mode (**not `Autopilot`**) with
  `chat.agentHost.handoffs.enabled` enabled in VS Code Settings (start a new chat session after
  toggling) so native handoff buttons appear.
- Start at Stage 0 (`deliver-spec-seams`) and escalate only on genuine blockers.
- Use `./node_modules/.bin/copilot-deliver` (fall back to `pnpm exec copilot-deliver`) for `verify`,
  `checkpoint` and `evidence`, and run `node scripts/audit-gate.mjs` as the single audit entry point
  (stopping immediately on exit code `3` and surfacing `BLOCKED.md`). Governance findings printed by
  the audit gate are CODEOWNERS review items, not anti-cheat violations, and must not stall Stage 3.
- Commit the delivery on a dedicated branch before generating the evidence, so the manifest binds the
  real commit SHA; never push to `main` yourself.
- **FORBIDDEN — no subagent or inline self-review:** Never invoke `deliver-verifier` via a subagent
  (`runSubagent` / background sub-agent) and never run verification inline on the implementer's model.
  Because `.github/agents/deliver-verifier.agent.md` intentionally pins no `model:` field, subagent
  or `Autopilot` execution inherits the implementer's model and silently defeats distinct-model
  verification.
- **Stop after Stage 3 evidence:** Once deterministic checks and evidence pass (`Pending read-only
  verifier`), **stop** and never self-report verifier `APPROVE`. Hand off via interactive
  `request_agent_handoff` (`label: Hand off to read-only deliver-verifier`, `agent: deliver-verifier`,
  and the read-only review prompt for `.github/skills/deliver-pr-verifier/SKILL.md`). If
  `request_agent_handoff` is unavailable or suppressed, stop immediately and tell the user to click
  the **Hand off to read-only deliver-verifier** button or open a fresh interactive `deliver-verifier`
  session in the Agent picker on a distinct model from their own catalog.
