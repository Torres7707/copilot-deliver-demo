---
applyTo: "schemas/**,docs/specs/**,.github/**,scripts/verify.sh,.copilot-deliver.json"
---

# Protected Paths Guardrail

Files matching this rule define frozen contracts, acceptance specifications, verification gates, hook guards, and repository governance.

## Rules
1. Treat frozen specs (`docs/specs/**`) and contracts (`schemas/**`) as read-only during implementation.
2. Do not edit `.copilot-deliver.json`, `scripts/verify.sh`, or `.github/**` (including `.github/hooks/`) to bypass, weaken, or silence checks.
3. Never add or extend waivers in `.copilot-deliver.json` on the same branch being verified; waivers are only honored from the trusted base branch.
4. If a task cannot be completed without modifying a protected file, stop and escalate with a written rationale and proposed diff.
