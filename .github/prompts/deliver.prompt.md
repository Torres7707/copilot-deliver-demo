---
agent: deliver
mode: agent
description: Start the copilot-deliver Stage 0 to Stage 3 workflow for a spec file or feature request.
---

Execute the `copilot-deliver` pipeline using the `deliver` agent for the requested specification path or task.

- Start at Stage 0 (`deliver-spec-seams`) and escalate only on genuine blockers.
- Use `copilot-deliver verify`, `copilot-deliver audit`, `copilot-deliver checkpoint` (stopping immediately on exit code `3` and surfacing `BLOCKED.md`), and `copilot-deliver evidence` in the integrated terminal.
- After deterministic checks and evidence pass, ask the user to click the handoff button to `deliver-verifier` for independent read-only review.
