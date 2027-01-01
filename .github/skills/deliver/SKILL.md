---
name: deliver
description: Run the copilot-deliver Stage 0 to Stage 3 delivery workflow for a spec file (e.g. docs/specs/order-export.md) inside the VS Code Agent UI, then hand off to the read-only deliver-verifier.
argument-hint: 'docs/specs/<spec>.md'
---

# Copilot Deliver (`/deliver`)

Start the delivery workflow for the spec path or feature request the user asked for. The request
arrives as `$ARGUMENTS`; if `$ARGUMENTS` is empty, default to `docs/specs/order-export.md` (the
pre-seeded, deliberately unimplemented export spec) unless the user named another spec in their
message. Ask the user only when a genuine blocker makes the choice material.

> **Interactive mode required:** Native handoff buttons require running the `deliver` custom agent
> in normal interactive mode (**not `Autopilot`**) with `chat.agentHost.handoffs.enabled` enabled in
> VS Code Settings (start a new chat session after toggling). Typing `/deliver` inside `Autopilot`
> loads only this Skill and does not switch to the `deliver` agent's `handoffs:`.

## CLI invocation in the integrated terminal

The CLI is a pinned git devDependency (`github:Torres7707/copilot-deliver#59f3d9a0d7cb782a819f0fdbe51e3505c329c862`,
version 0.1.2). It builds itself during `pnpm install`, so it is already on disk. Define `<CD>` once
at the start of the run and use it for every CLI call in the steps below:

- `./node_modules/.bin/copilot-deliver` when that file exists (the normal case after `pnpm install`);
- otherwise `pnpm exec copilot-deliver`;
- otherwise `npx --no-install copilot-deliver`.

Do not invent a second wrapper script. `node scripts/ensure-copilot-deliver.mjs` only verifies that
the pinned binary is present and reports its version; it is not needed to run any command.

## Stage 0: Spec Disambiguation

1. Read the target spec file and follow `.github/skills/deliver-spec-seams/SKILL.md`.
2. Generate a short run ID (for example `feat-YYYYMMDD`) and record the Stage 0 status:
   `<CD> checkpoint --run <runId> --stage 0 --status clear --summary "<summary>" --spec <specPath>`
3. Ask the user ONLY if there is a genuine blocking ambiguity or frozen-contract conflict.
4. When starting on `main`, create a delivery branch from the current `HEAD` with `git switch -c feat/<slug>` (or `--create` / `--create=feat/<slug>`) or `git checkout -b feat/<slug>` (optional `-q` / `--quiet`). Switching to an existing branch, passing a start-point, force/orphan/restore flags, or restoring files remains blocked by `preToolUse`.

## Stage 1: Failing Acceptance Tests

1. Follow `.github/skills/deliver-implement-guard/SKILL.md` to write failing tests annotated with every `AC-N` ID.
2. Newly created `tests/e2e/` test files for the current delivery (absent on the delivery base ref) support iterative editing (`edit`, `edit_file`, `write_file`, and non-delete `apply_patch` updates) during development, and `git add --dry-run` / `-n` can probe a new `tests/e2e/` test path before it exists on disk (create the file on disk before a real `git add <path>`). Baseline existing tests under `tests/e2e/` and all deletions, renames/moves, non-test files, and symlinks remain strictly blocked.
3. Record completion:
   `<CD> checkpoint --run <runId> --stage 1 --status done --summary "<tests added>" --spec <specPath>`

## Stage 2: Guarded Implementation & Repair Loop

1. Implement minimal production code to satisfy every acceptance criterion without weakening tests or touching protected paths.
2. Run the gates in the integrated terminal:
   - `<CD> verify`
   - **the one official audit entry point of this repository**: `node scripts/audit-gate.mjs`
     (exactly what CI runs - do NOT also run a second, differently scoped audit such as
     `<CD> audit --base origin/main`; two audits with two scopes confuse the next step)
   - `<CD> checkpoint --run <runId> --stage 2 --status done --summary "gates green" --spec <specPath>`
3. If a gate fails, record `--status failed --reason "<error>"` with the same `--run` id. Stop
   immediately on exit code `3` (three identical normalized error fingerprints) and show the
   generated `BLOCKED.md` instead of looping further.

### Reading the audit-gate output (important)

`node scripts/audit-gate.mjs` prints two different kinds of finding, and they are NOT the same thing:

- **anti-cheat findings** (`anti-cheat: ...`) are real violations - weakened tests, relaxed
  TypeScript strictness, new lint suppressions, a hand-edited generated artifact. They are fatal:
  fix them and re-run the gate before continuing.
- **governance findings** (`governance (CODEOWNERS review): ...`) are the `protected-path-modified`
  entries for files under `.github/`, `scripts/verify.sh`, `playwright.config.ts`, `tests/e2e/` and
  friends. They are **governance items for CODEOWNERS to review, not anti-cheat violations**. A
  legitimate delivery touches exactly those paths - the pipeline itself tells you to write
  acceptance tests in `tests/e2e/` - so these findings are expected and must **not** stall Stage 3.
  As long as the gate exit code is 0 (that is: zero anti-cheat findings), continue with Stage 3 even
  though governance findings are listed.

## Stage 3: Commit, Evidence & Independent Verifier Handoff

1. **Commit before you build the evidence.** Work on a dedicated delivery branch (for example
   `feat/<slug>`). Commit the business code and its tests there, then bind the evidence to that
   commit:
   - Never commit the gate-bypass helpers you may have touched while debugging, and never commit
     `.github/skills/deliver` itself.
   - Never push to `main` yourself, and never force-push anywhere.
   - If the environment forbids you from committing, commit and open the PR first, then re-run the
     evidence step below so the manifest binds the final commit SHA.
2. Make sure Playwright produced `.copilot-deliver/evidence/playwright-raw.json` through the
   configured reporter (`pnpm test:e2e` if needed), then run:
   `<CD> evidence --spec <specPath>`
3. Confirm every acceptance criterion is `VERIFIED` (failed = 0, unverified = 0) and summarize the
   AC / Test / Screenshot table. The table's last column legitimately reads `Pending read-only
   verifier` until the independent verifier runs. **Stop here** after generating and summarizing
   the evidence — never self-report verifier `APPROVE`.
4. **Interactive handoff (no subagent or inline self-review).**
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
- `<CD> logs` (flags: `--errors`, `--hooks`, `--json`, `--export`, `-o, --output`): `--export` outputs a redacted, `~/`-anonymized GitHub-Issue-ready Markdown diagnostic report; `--output` / `-o` / `--cwd` cannot target protected paths.
- Inline `node -e` / `-p` / `--print` / `--eval` is allowed only when provably read-only (literal non-protected, non-`.env*` paths passed to read-only `fs` methods, pure `JSON` / `Object` / `Array` / `Math` helpers, and `console.*` or `process.stdout` / `stderr.write`; no writes, spawns, network, dynamic `require` / `import`, comments, template literals, or extra flags/args), so a read-only `node -e` JSON summary can be chained after an audited read such as `<CD> evidence --spec <spec> --json > /tmp/...`. A non-read-only `node` denial suggests folding the JSON parsing into a single read-only `node -e` call or using `<CD> logs --json`. The allowlist is enforced inside protected-path chains and on protected/ancestor/`.env*` reads: in those cases reading protected paths/ancestors or `.env*` files, piping protected output into `node -e`, non-read-only `node -e` (writes/spawns/network), and repo-write redirects stay denied, while a standalone side-effecting `node -e` that references no protected path, ancestor, or `.env*` file is outside this rule and remains allowed; out-of-repo absolute paths are excluded from protected-ancestor matching while symlinks resolving into the repository remain blocked.
- Shell redirects (`>` / `>>` / quoted-delimiter heredoc) may create or append only `tests/e2e/` test files absent from the delivery base ref, reusing the fail-closed base-ref and protected-pattern checks; base-ref tests, all other protected paths, and ambiguous targets (substitutions, globbing, quoting) stay denied, and unterminated heredocs fail closed. `git commit` heredoc messages (`-m "$(cat <<'EOF' ...)"` / `-F - <<'EOF'`) are allowed by masking heredoc bodies from path-candidate extraction and relaxing command-substitution denial only for audited-safe outer commands with fully read-only substitutions; embedded substitutions in unquoted heredocs are still evaluated, while protected pathspecs, `.env*`, `git push`, `--no-verify`, `--all`, redirects, and dangerous substitutions stay denied. Read-only inline `node -e` loop statements (`for (const|let x of ...)`, `for (const|let x in ...)`, and traditional `for (let i = ...; ...; i++)` counters with `arr[i]` indexing of bound value identifiers) are allowed with every loop body parsed in a cloned scope so loop bindings cannot leak, be redeclared, or be overwritten; unsupported loop forms, assignments, `++`/`--` updates, unknown calls/members, writes, dynamic `require`/`import`, network/spawn, and `process.exit` stay denied fail-closed. Read-only inline `jq` queries pass a fail-closed validator (bounded read-only flags, no `-f`/`--from-file`, `-L`, `--rawfile`, `--args`, output flags, stdin/descriptor aliases, environment/system access, or assignment/update operators), while direct `jq` file operands on baseline `tests/e2e/` or governance paths remain denied.
