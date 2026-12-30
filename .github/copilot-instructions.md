<!-- copilot-deliver:start -->
# Repository Delivery Guardrails

## Commands
- Typecheck: `pnpm run typecheck`
- Lint: `pnpm run lint`
- Unit tests: `pnpm run test`
- Build: `pnpm run build`
- E2E tests: `pnpm run test:e2e`
- API codegen: `pnpm run api:gen`
- Full gate: `./scripts/verify.sh`

## Delivery Modes
- **VS Code Agent UI (`/deliver`)**: Invoke `.github/prompts/deliver.prompt.md` (`deliver.agent.md`) and hand off to `deliver-verifier`.
- **Local Auto-Runner (`vscode-agent`)**: `copilot-deliver run <spec-or-issue>` dispatches `code chat` with `.github/hooks/hooks.json` and `checkpoint` receipts.

## Architecture & Workspace
- Package manager: `pnpm` (single package)
- Contract mode: `generated-from-schema`
- Keep changes strictly scoped to the assigned spec and acceptance criteria.

## Non-Negotiable Redlines
- Never weaken tests, lint rules, TypeScript strictness, or retry settings to pass checks.
- Never introduce `.skip`, `.only`, `.todo`, or empty assertions in acceptance tests.
- Never read, log, commit, or paste `.env*` secrets or credentials.
- Never edit `.github/hooks/`, `.github/workflows/`, `schemas/`, `scripts/verify.sh`, `.copilot-deliver.json`, or `docs/specs/`.
- Record stage completion via `copilot-deliver checkpoint`; stop on exit `3` (`BLOCKED.md`).

## Copilot Assets
- Orchestrator: `.github/agents/deliver.agent.md` + `.github/prompts/deliver.prompt.md`
- Verifier: `.github/agents/deliver-verifier.agent.md` (read-only, distinct model)
- Hooks: `.github/hooks/hooks.json` (`preToolUse` guard + silent `stop` signal)
- Skills: `.github/skills/deliver-{spec-seams,implement-guard,pr-verifier}/SKILL.md`
<!-- copilot-deliver:end -->
