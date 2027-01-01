---
name: deliver
description: Orchestrate the copilot-deliver Stage 0 to Stage 3 workflow inside the VS Code Agent UI and hand off cleanly to the read-only deliver-verifier.
handoffs:
  - label: Hand off to read-only deliver-verifier
    agent: deliver-verifier
    prompt: Review the diff, .copilot-deliver/evidence/ manifest, and every acceptance criterion in strictly read-only mode following .github/skills/deliver-pr-verifier/SKILL.md. Report VERIFIED or UNVERIFIED with concrete findings.
    send: false
---

# Copilot Deliver Orchestrator

Run the full delivery workflow directly inside VS Code Agent UI with zero external runner required.
Default posture: **escalate only on blocker**.

## CLI invocation

`copilot-deliver` is a pinned git devDependency (v0.1.2, commit `59f3d9a0d7cb782a819f0fdbe51e3505c329c862`)
that builds itself during `pnpm install`. Use `./node_modules/.bin/copilot-deliver` (fall back to
`pnpm exec copilot-deliver`) for every CLI call below. Do not create a second wrapper script.

## Stage 0: Spec Disambiguation
1. Follow `.github/skills/deliver-spec-seams/SKILL.md`.
2. Generate a short run ID (for example `feat-YYYYMMDD`) and record Stage 0 status:
   `./node_modules/.bin/copilot-deliver checkpoint --run <runId> --stage 0 --status clear --summary "<summary>" --spec <specPath>`
3. Ask the user ONLY if there is a genuine blocking ambiguity or frozen-contract conflict.
   During spec drafting, when no spec exists yet, use `.github/skills/grill-spec/SKILL.md` to turn a natural-language request into an approved spec without altering the Stage 0 flow above.
4. When starting on `main`, create a delivery branch from the current `HEAD` with `git switch -c feat/<slug>` (or `--create` / `--create=feat/<slug>`) or `git checkout -b feat/<slug>` (optional `-q` / `--quiet`). Switching to an existing branch, passing a start-point, force/orphan/restore flags, or restoring files remains blocked by `preToolUse`.

## Stage 1: Failing Acceptance Tests
1. Follow `.github/skills/deliver-implement-guard/SKILL.md` to write failing tests annotated with every `AC-N` ID.
2. Newly created `tests/e2e/` test files for the current delivery (absent on the delivery base ref) support iterative editing (`edit`, `edit_file`, `write_file`, and non-delete `apply_patch` updates) during development, and `git add --dry-run` / `-n` can probe a new `tests/e2e/` test path before it exists on disk (create the file on disk before a real `git add <path>`). Baseline existing tests under `tests/e2e/` and all deletions, renames/moves, non-test files, and symlinks remain strictly blocked.
3. Record completion:
   `./node_modules/.bin/copilot-deliver checkpoint --run <runId> --stage 1 --status done --summary "<tests added>" --spec <specPath>`

## Stage 2: Guarded Implementation & Repair Loop
1. Implement minimal production code to satisfy every acceptance criterion without weakening tests or touching protected paths.
2. Run the standalone gates in the integrated terminal:
   - `./node_modules/.bin/copilot-deliver verify`
   - `node scripts/audit-gate.mjs` - the ONE official audit entry point of this repository, identical
     to what CI runs. Do not run a second audit with a different scope; two differently scoped audits
     make the next step ambiguous.
3. On failure, record the failure through the hard 3-round circuit breaker:
   `./node_modules/.bin/copilot-deliver checkpoint --run <runId> --stage 2 --status failed --error "<error output>" --spec <specPath>`
   - Exit code `3` means the breaker tripped (`3` consecutive identical normalized error fingerprints) or a `contract_conflict` was recorded. **`BLOCKED.md` has been generated - stop immediately and ask the user how to proceed.**
4. When `verify` and the audit gate both pass, record completion:
   `./node_modules/.bin/copilot-deliver checkpoint --run <runId> --stage 2 --status done --summary "<summary>" --spec <specPath>`

### Anti-cheat versus governance

`node scripts/audit-gate.mjs` separates two kinds of finding:

- **anti-cheat findings** (`anti-cheat: ...`) are violations and are fatal - fix them and re-run the gate;
- **governance findings** (`governance (CODEOWNERS review): ...`, the `protected-path-modified` entries for
  `.github/`, `scripts/verify.sh`, `playwright.config.ts`, `tests/e2e/`) are CODEOWNERS review items,
  not anti-cheat violations. A legitimate delivery touches those paths on purpose, so they must
  **not** stall Stage 3: continue as long as the gate exit code is 0.

## Stage 3: Commit, Evidence & Independent Verifier Handoff
1. Work on a dedicated delivery branch (for example `feat/<slug>`) and commit the business code and its
   tests there before generating the evidence, so the manifest binds the real commit SHA. Never commit
   gate-bypass helpers you touched while debugging, never commit `.github/skills/deliver` itself, and
   never push to `main` yourself. If committing is not allowed in this environment, commit and open
   the PR first and then re-run the evidence step so it binds the final commit SHA.
2. Generate Playwright report evidence (for example `.copilot-deliver/evidence/playwright-raw.json` via
   the `copilot-deliver/playwright-reporter` export), then run
   `./node_modules/.bin/copilot-deliver evidence --spec <specPath> --json` in the integrated terminal and
   confirm every `AC-N` is verified (`failed: 0`, `unverified: 0`). The evidence table's verifier column
   legitimately reads `Pending read-only verifier` until the independent verifier runs. **Stop here**
   after generating and summarizing the evidence — never self-report verifier `APPROVE`.
3. **Interactive handoff (no subagent or inline self-review).**
   - **Prerequisites for native handoff buttons:** Run the `deliver` custom agent in normal interactive
     mode (**not `Autopilot`**) with `chat.agentHost.handoffs.enabled` enabled in VS Code Settings
     (start a new chat session after toggling).
   - **FORBIDDEN — no subagent or inline self-review:** Never invoke `deliver-verifier` via a subagent
     (`runSubagent` or any background sub-agent) and never run verification inline on the implementer's
     model. Because `.github/agents/deliver-verifier.agent.md` intentionally pins no `model:` field,
     subagent or `Autopilot` execution inherits the implementer's model and silently defeats
     distinct-model verification.
   - **Required handoff:** After stopping at `Pending read-only verifier`, call the interactive
     `request_agent_handoff` tool with:
     - `label`: `Hand off to read-only deliver-verifier`
     - `agent`: `deliver-verifier`
     - `prompt`: `Review the diff, .copilot-deliver/evidence/ manifest, and every acceptance criterion in strictly read-only mode following .github/skills/deliver-pr-verifier/SKILL.md. Report VERIFIED or UNVERIFIED with concrete findings.`
   - **Fallback when `request_agent_handoff` is unavailable or suppressed:** Stop immediately and tell
     the user to click the **Hand off to read-only deliver-verifier** button or open a fresh
     interactive `deliver-verifier` session in the Agent picker on a distinct model from their own
     catalog and paste that review prompt.

## Diagnostic logs
- Unified redacted JSONL logs: `.copilot-deliver/logs/cli.jsonl`, `.copilot-deliver/logs/errors.jsonl`, and `.copilot-deliver/hooks/pre-tool.jsonl` (auto-enabled when `.copilot-deliver.json` or `.copilot-deliver/` exists; opt out globally with `COPILOT_DELIVER_LOG=0`/`false`, hook-only opt-out with `COPILOT_DELIVER_HOOK_LOG=0`/`false`; 5 MB rotation).
- Optional `COPILOT_DELIVER_DENY_WEBHOOK`: off by default; when set to an `http://` or `https://` endpoint, POSTs sanitized deny records with a 1.5s timeout; failures are silently isolated and never alter hook decisions or exit codes.
- `./node_modules/.bin/copilot-deliver logs` (flags: `--errors`, `--hooks`, `--json`, `--export`, `-o, --output`): `--export` outputs a redacted, `~/`-anonymized GitHub-Issue-ready Markdown diagnostic report; `--output` / `-o` / `--cwd` cannot target protected paths.
- Inline `node -e` / `-p` / `--print` / `--eval` is allowed only when provably read-only (literal non-protected, non-`.env*` paths passed to read-only `fs` methods, pure `JSON` / `Object` / `Array` / `Math` helpers, and `console.*` or `process.stdout` / `stderr.write`; no writes, spawns, network, dynamic `require` / `import`, comments, template literals, or extra flags/args), so a read-only `node -e` JSON summary can be chained after an audited read such as `copilot-deliver evidence --spec <spec> --json > /tmp/...`. A non-read-only `node` denial suggests folding the JSON parsing into a single read-only `node -e` call or using `./node_modules/.bin/copilot-deliver logs --json`. The allowlist is enforced inside protected-path chains and on protected/ancestor/`.env*` reads: in those cases reading protected paths/ancestors or `.env*` files, piping protected output into `node -e`, non-read-only `node -e` (writes/spawns/network), and repo-write redirects stay denied, while a standalone side-effecting `node -e` that references no protected path, ancestor, or `.env*` file is outside this rule and remains allowed; out-of-repo absolute paths are excluded from protected-ancestor matching while symlinks resolving into the repository remain blocked.
- Shell redirects (`>` / `>>` / quoted-delimiter heredoc) may create or append only `tests/e2e/` test files absent from the delivery base ref, reusing the fail-closed base-ref and protected-pattern checks; base-ref tests, all other protected paths, and ambiguous targets (substitutions, globbing, quoting) stay denied, and unterminated heredocs fail closed. `git commit` heredoc messages (`-m "$(cat <<'EOF' ...)"` / `-F - <<'EOF'`) are allowed by masking heredoc bodies from path-candidate extraction and relaxing command-substitution denial only for audited-safe outer commands with fully read-only substitutions; embedded substitutions in unquoted heredocs are still evaluated, while protected pathspecs, `.env*`, `git push`, `--no-verify`, `--all`, redirects, and dangerous substitutions stay denied. Read-only inline `node -e` loop statements (`for (const|let x of ...)`, `for (const|let x in ...)`, and traditional `for (let i = ...; ...; i++)` counters with `arr[i]` indexing of bound value identifiers) are allowed with every loop body parsed in a cloned scope so loop bindings cannot leak, be redeclared, or be overwritten; unsupported loop forms, assignments, `++`/`--` updates, unknown calls/members, writes, dynamic `require`/`import`, network/spawn, and `process.exit` stay denied fail-closed. Read-only inline `jq` queries pass a fail-closed validator (bounded read-only flags, no `-f`/`--from-file`, `-L`, `--rawfile`, `--args`, output flags, stdin/descriptor aliases, environment/system access, or assignment/update operators), while direct `jq` file operands on baseline `tests/e2e/` or governance paths remain denied.

## Redlines
- Never weaken tests, lint rules, TypeScript config, or retry settings.
- Never edit `.github/hooks/`, `.github/workflows/`, `schemas/`, `scripts/verify.sh`, `.copilot-deliver.json`, or `docs/specs/`.
- Never read, print, or commit `.env*` secrets.
- Never invoke `deliver-verifier` via subagent (`runSubagent` / background sub-agent), never run verification inline on the implementer's model, and never self-report verifier `APPROVE`.
