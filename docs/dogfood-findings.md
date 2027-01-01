# Dogfood Findings — copilot-deliver @ d2213a8

Findings from building this repository from an empty directory with the real
`copilot-deliver` CLI pinned at commit `d2213a846be6f88af939575e8f98ae560bd0e294` (`d2213a8`).
Every finding below was reproduced against the real binary; nothing is inferred from reading source alone.

> **Update:** the findings below are kept verbatim from the `d2213a8` pass. What changed with v0.1.1
> (`bbd49f6`) - including which workarounds are still needed - is recorded in
> [Re-verification against copilot-deliver v0.1.1](#re-verification-against-copilot-deliver-v011-bbd49f6)
> at the end of this file.

Environment: macOS (darwin arm64), Node v26.15.0, pnpm 12.29.0, git 2.35.3, gh 2.103.3,
VS Code CLI 1.151.1. `copilot` CLI is not installed (optional; `doctor` reports `skip`).

---

## F1 — BLOCKER: the package is not installable from npm, and `init` emits assets that assume it is

**Severity: blocker (blocks the documented CI path out of the box).**

`copilot-deliver` has no `prepare` script and is not published to npm, so `github:Torres7707/copilot-deliver`
cannot produce `dist/`, and `npx copilot-deliver` cannot resolve at all. But `init` still scaffolds two
assets that assume a published package:

- `scripts/verify.sh` runs `npx copilot-deliver audit` and `npx copilot-deliver verify "$@"`.
- `.github/workflows/copilot-deliver-ci.yml` runs `npx --yes copilot-deliver@0.1.0 audit` and `... verify`.
- `.github/hooks/hooks.json` invokes a bare `copilot-deliver` command (requires a global install).

All three fail on a fresh clone. **Workaround in this repo:** `scripts/ensure-copilot-deliver.mjs` checks out
the pinned commit into a gitignored `.tools/copilot-deliver`, runs `pnpm install --frozen-lockfile && pnpm build`,
and `scripts/copilot-deliver.mjs` forwards to the resulting real binary. The three generated assets were
then edited to call that wrapper. **Suggested upstream fix:** either publish to npm, or have `init` detect an
unpublished/local build and emit a wrapper-based `verify.sh` and workflow.

## F2 — BLOCKER: `audit` can never be green on a repository's first delivery PR

**Severity: blocker (makes the documented "audit must pass" gate unsatisfiable at bootstrap).**

`audit` loads `.copilot-deliver.json` **from the base ref** (`src/audit/index.ts`, `loadAuthoritativeConfig`).
On a repository's first delivery PR that file does not exist at the base ref, so audit reports:

- `config-not-at-base-ref` (error), and
- one `protected-path-modified` (error) for **every** newly created governance file
  (`.copilot-deliver.json`, `.github/**`, `schemas/`, `scripts/verify.sh`, `tsconfig*.json`,
  `eslint.config.*`, `playwright.config.*`, `vitest.config.*`, `tests/e2e/**`).

Measured on this repo's PR #1: **22 errors, `ok: false`**, with `configSource: "working-tree"`. This is
structural, not a real anti-cheat signal. `--mode observe` reports the same 22 findings but returns
`ok: true`, so the information is not lost.

**Workaround in this repo:** `scripts/audit-gate.mjs` runs two audits — a strict config-backed one against
the commit that first added `.copilot-deliver.json` (all anti-cheat rules fatal) and an observe-mode one
against the default base (findings stay visible; only `config-not-at-base-ref` and `protected-path-modified`
are tolerated). **Suggested upstream fix:** ship a documented `--bootstrap` / `--allow-missing-base-config`
mode, or treat `config-not-at-base-ref` plus governance-only `protected-path-modified` as warnings while
the config is absent at the base ref.

## F3 — MAJOR: `protected-path-modified` contradicts the pipeline's own Stage 1

**Severity: major (a legitimate delivery is reported as a violation).**

`DEFAULT_PROTECTED_PATHS` includes `tests/e2e/`, while Stage 1 (`buildStage1Prompt`) instructs the agent to
"Write failing acceptance tests annotated with every acceptance criterion ID". On a feature's first delivery
the E2E suite is necessarily a **new** file under `tests/e2e/`, so audit always reports
`protected-path-modified` for it — even when the tests are perfect.

On this PR the strict audit reports exactly that for `tests/e2e/orders-console.spec.ts`, plus one for
`playwright.config.ts`.

**Important:** this does **not** weaken anti-cheat. The AST and config-diff rules run per file independently
of path protection. Verified directly: injecting `test.skip(...)` into the protected
`tests/e2e/orders-console.spec.ts` still produced `test-skips-increased`. All four cheat classes were
confirmed caught (see F9).

**Workaround in this repo:** `scripts/audit-gate.mjs` classifies `protected-path-modified` as a *governance*
finding (human CODEOWNERS review required) and keeps every anti-cheat rule fatal.
**Suggested upstream fix:** exempt newly added files under `tests/e2e/` from `protected-path-modified` while
keeping the AST test-delta rules strict, or downgrade it to `warn` and rely on CODEOWNERS for enforcement.

## F4 — MAJOR: `init` in a non-JSON run prints the wrong summary and hides the guidance

**Severity: major (misleading UX on the empty-directory guard).**

With no `package.json`, `init` correctly refuses to pick a stack, writes nothing, and exits `1`. In `--json`
mode the plan carries the full official-scaffolding guidance (`plan.warnings`, 7 lines naming Vite, Next.js,
Nuxt, SvelteKit, Open-WC). In the default human mode it prints only:

```text
Applied 0 init action(s).
```

and exits `1` — the guidance is invisible, and "Applied 0" reads like a success. The human branch
(`src/cli/index.ts`) never renders `plan.warnings`.

**Suggested upstream fix:** print `plan.warnings` in the non-JSON path and say "Refused: no package.json"
instead of "Applied 0 init action(s)."

## F5 — MAJOR: `run --driver mock` cannot complete from the CLI

**Severity: major (the documented offline driver is unusable as shipped).**

`MockCopilotDriver.invoke` returns `stdout: ''` when no responses are queued, and `parseStage0Verdict` then
throws `ExternalToolError: Expected JSON output from Copilot, received empty output`. Reproduced with both
`--dry-run` and a full run: both exit `1` with that message. `MockCopilotDriver`'s `responses`/`handler`
options are only reachable through the programmatic API, never from the CLI, so there is no way to drive a
mock run end to end.

**Suggested upstream fix:** have `--driver mock` emit a default Stage 0 `clear` verdict (and canned
stage 1/2/3 responses), or document that `mock` is programmatic-only.

## F6 — MINOR: `init` skips an existing `docs/feature-map.md` and offers no merge path

`init` plans `skip docs/feature-map.md` ("File already exists (use --force to overwrite)"). `--force`
overwrites wholesale, so a repository that already curates a feature map must either lose it or hand-merge.
A merge-in-place path (as exists for `.gitignore` and `copilot-instructions.md`) would be safer.

## F7 — MINOR: `init` writes a placeholder CODEOWNERS owner that does not exist

`.github/CODEOWNERS` is generated with `@your-org/maintainers` on every governance path. `doctor`'s
`codeowners` check only verifies that *some* owner is listed, so it reports `pass` for a non-existent team.
Until the placeholder is replaced, CODEOWNERS review cannot actually be requested. This repo replaced it
with the real owner.

## F8 — MINOR: `evidence` reports `ok: true` while the verifier column still says "Pending"

`evidence` exits `0` with `summary.unverified === 0`, but every row of the generated PR table ends with
`_Pending read-only verifier_`. That is by design (the independent verifier is a separate step), yet the
combination of a green exit code and a "Pending" column is easy to misread as "fully verified".
Worth an explicit note in the table header or the exit-code documentation.

## F9 — Verified working well (no action needed)

Reproduced and confirmed correct against the real binary:

| Check | Result |
| --- | --- |
| Empty-directory guard | refuses to scaffold, writes nothing, exits 1, emits official-starter guidance (JSON mode) |
| `doctor` | `ok: true`; 9 pass / 1 warn (branch protection) / 1 skip (optional `copilot` CLI); all three modes reported |
| `verify` | 6/6 stages green: apiGen (with generated-artifact drift detection), typecheck, lint, test (42), build, e2e (16) |
| `verify` zero-test guard | `parseTestRunOutput` correctly parses Vitest counts (`testsRun: 42`) |
| `evidence` | 5/5 AC VERIFIED, 16/16 screenshots sha256-bound, `failed: 0`, `unverified: 0`, real `commitSha` |
| Spec parser | `orders-console` -> AC-1..AC-5, `order-export` -> AC-1..AC-4, out-of-scope and contract sections extracted |
| `hook-pre-tool` | correct allow/deny: protected paths, `.env*` (`.env.example` allowed), `rm -rf /`, `git push`, `git reset --hard`, redirect into `schemas/`, interpreter touching `scripts/`; deny exits `2`; malformed stdin fails closed |
| `checkpoint` | 3-round identical-error breaker: rounds 1-2 exit `0`, round 3 exits `3` and writes `BLOCKED.md` with fingerprint `5314217d5a7b1c6f` |
| `hook-stop` | silent skip with exit `0` when no run is active |
| Anti-cheat coverage | all four cheat classes caught: `test-skips-increased`, `tsconfig-strictness-relaxed`, `generated-artifact-tampered`, `suppression-comments-increased` |
| Playwright reporter | `CopilotDeliverPlaywrightReporter` records `acIds`, `state`, `route`, `viewport`, image and axe attachments for all 16 tests |

## F11 — MAJOR: `audit`'s `ok: false` can be caused by a finding the pipeline itself requires

**Severity: major (found by an independent read-only review of this repo's own gate, not by `copilot-deliver`).**

`audit` sets `ok: false` whenever ANY error-severity finding exists, including the F3
`protected-path-modified` on `tests/e2e/**` that Stage 1 forces. A wrapper that simply checks
`report.ok === true` therefore fails on a perfectly legitimate delivery, and a wrapper that only
inspects `findings[]` fails OPEN when the audit fails for a non-finding reason. Both failure modes
were reproduced against `scripts/audit-gate.mjs` and fixed: the gate now fails closed on an
unclassifiable failure (`ok !== true` with zero error findings) while passing when `ok: false` is
caused solely by a tolerated governance finding.

**Suggested upstream fix:** expose a machine-readable severity split (for example
`findingsByClass: { antiCheat, governance }`) or a documented `ok`/`okIgnoringGovernance` pair so
consumers do not have to reimplement this classification.

## F12 — MAJOR: `DEFAULT_PROTECTED_PATHS` protects the gate's own enforcement files with no escape hatch

`.github/**`, `.copilot-deliver.json`, `schemas/`, and `scripts/verify.sh` are protected, which is
correct, but `audit` offers no way to distinguish "an agent edited the judge" from "a maintainer
legitimately changed governance in a reviewed commit". Because this repository has no branch
protection configured, the only remaining defence is CODEOWNERS review, which GitHub does not
enforce without branch protection.

**Workaround in this repo:** `scripts/audit-gate.mjs` keeps those paths FATAL and tolerates only
`tests/e2e/**`. Verified: tampering with any of `.github/hooks/hooks.json`, `.copilot-deliver.json`,
`schemas/openapi.yaml`, `scripts/verify.sh`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`
or `playwright.config.ts` fails the gate.
**Suggested upstream fix:** document that protected-path enforcement must be paired with branch
protection, or add a reviewed-waiver mechanism for governance commits.

## F13 — MAJOR: a hardcoded verifier model id makes the GUI handoff fail on catalogs that do not have it

**Severity: major (blocks Stage 3 in the real GUI).**

`copilot-deliver init` scaffolds `.github/agents/deliver-verifier.agent.md` with `model: gpt-4.1`. The
model catalog of a VS Code subscription is not the same everywhere: on a catalog that does not contain
`gpt-4.1`, the agent cannot be selected, so `request_agent_handoff` (VS Code 1.151+) fails instead of
falling back to the handoff button or the agent picker. The same id is also copied into
`runner.verifierModel` in `.copilot-deliver.json`, so the headless runner asks for a model the user does
not have either.

**Workaround in this repo:** the verifier agent pins **no** model id. `model-policy: required` and the
read-only `tools: [read, search]` list stay, so the runtime still asks for a model, and the user picks one
from their own catalog that differs from the implementer model. `runner.verifierModel` is set to a model
that exists in the owner's catalog (`Hy4.1 flash Free`); it must differ from
`runner.implementerModel` (`claude-sonnet-4`), which the upstream check enforces fail-closed. If your own
catalog uses a different name, change the value in `.copilot-deliver.json` accordingly - nothing else in
the repository hardcodes a model.

**Suggested upstream fix:** `init` should scaffold the verifier agent without a model id. Upstream PR #4
(v0.1.2) removes the pinned id for exactly this reason - a retired id makes the agent unselectable in newer
runtimes - and moves the distinct-model guarantee to `runner.verifierModel` plus the agent instructions.

## F14 — MAJOR: Autopilot + `/deliver` Skill suppresses handoff buttons and allows same-model subagent self-review

**Severity: major (breaks interactive Stage 3 handoff and silently bypasses distinct-model verification).**

- **Why handoff buttons did not appear:** Typing `/deliver` inside `Autopilot` loads only
  `.github/skills/deliver/SKILL.md` and does not switch to `.github/agents/deliver.agent.md`, where
  `handoffs:` is declared. `Autopilot` also suppresses interactive handoff buttons, and native
  handoff buttons require `chat.agentHost.handoffs.enabled` to be enabled in VS Code Settings (with
  a new chat session started after toggling).
- **Why subagent self-review bypasses distinct-model verification:** Because
  `.github/agents/deliver-verifier.agent.md` intentionally pins no `model:` field (F13), invoking
  `deliver-verifier` through a subagent (`runSubagent` / background sub-agent) or verifying inline
  under `Autopilot` inherits the implementer's active model instead of prompting for a distinct
  model, allowing the same model to self-review and even report verifier `APPROVE`.
- **Guardrails added in this repo:** `.github/agents/deliver.agent.md`,
  `.github/skills/deliver/SKILL.md`, and `.github/prompts/deliver.prompt.md` now explicitly forbid
  subagent or inline self-review, require Stage 3 to stop after generating evidence (`Pending
  read-only verifier`) without self-reporting verifier `APPROVE`, and require interactive
  `request_agent_handoff` (or stopping and instructing the user to click the handoff button or open a
  fresh interactive `deliver-verifier` session on a distinct model). `README.md` and
  `README.zh-CN.md` document interactive `deliver` custom-agent selection (not `Autopilot`),
  `chat.agentHost.handoffs.enabled`, and picking any available distinct model from the user's own
  catalog. Live VS Code GUI click-through in interactive `deliver` mode with
  `chat.agentHost.handoffs.enabled` remains an unverified manual boundary.
- **Suggested upstream fix:** `copilot-deliver init` templates should include the same
  no-subagent / no-self-review stop guardrail and document the interactive-mode and
  `chat.agentHost.handoffs.enabled` prerequisites.

## F15 — MAJOR: `hook-pre-tool` falsely blocked Copilot's built-in `view` read-file tool on protected paths

**Severity: major (blocks legitimate read-only inspection during live VS Code Copilot sessions).**

- **Symptom:** Once upstream PR #8 enabled fail-closed `toolArgs` inspection in `hook-pre-tool`,
  live VS Code dogfooding showed Copilot's built-in `view` tool being denied as a protected-path
  mutation when reading protected files such as `tests/e2e/orders-console.spec.ts`.
- **Root cause:** `READ_ONLY_TOOL_NAMES` in upstream `src/hooks/pre-tool.ts` did not include `view`
  (and other built-in read-only Copilot inspection tools), so `view` fell through to the
  protected-path write check. In the same audit, `SHELL_TOOL_NAMES` also omitted `powershell`,
  leaving Windows PowerShell commands outside shell-command inspection.
- **Resolution:** Fixed upstream in `copilot-deliver` PR #10 (`ac2b96e`, v0.1.2), which adds `view`
  and the other strictly read-only Copilot/VS Code inspection tools to `READ_ONLY_TOOL_NAMES` and
  adds `powershell` to `SHELL_TOOL_NAMES` while preserving `.env*` secret blocking and protected-path
  write denials (`edit`/`create`). Consumed here by updating the pinned commit to `ac2b96e` and
  re-verifying `view` allow (protected non-secret file), `view` deny (`.env`), and `edit` deny
  (protected file).

## F16 — MAJOR: `hook-pre-tool` raw-string regexes falsely blocked quoted punctuation and `2>&1` / chained Stage 0-3 commands

**Severity: major (blocks legitimate Stage 0-3 `copilot-deliver` shell invocations during live VS Code Copilot sessions).**

- **Symptom:** Live VS Code dogfooding showed `hook-pre-tool` denying legitimate shell invocations
  such as `copilot-deliver checkpoint ... --summary "Reuses GET /api/orders; no contract change." --spec docs/specs/order-export.md`
  (a semicolon inside a quoted `--summary` string) as well as Stage 0-3 commands using harmless
  file-descriptor redirection (`2>&1`) or simple chaining (such as `; echo "exit=$?"`).
- **Root cause:** `src/hooks/pre-tool.ts` checked whole command strings with naive raw-string
  chaining and redirection regexes that did not understand POSIX quoting or distinguish benign
  fd/null redirections (`2>&1`, `>/dev/null`, `</dev/null`) from mutating file redirections.
- **Resolution:** Fixed upstream in `copilot-deliver` PR #11 (`4182c7c`, v0.1.2), which replaces
  the raw-string regexes with a quote-aware POSIX shell parser (`src/hooks/shell-parser.ts`),
  evaluates each segment independently against an audited Stage 0-3 safe command allow-list,
  adds `ask_user` to `READ_ONLY_TOOL_NAMES`, and hardens bypass defenses (including command
  substitution inside quoted arguments, transitive pipe-to-shell, and mutating redirects).
  Consumed here by updating the pinned commit to `4182c7c` and re-verifying quoted
  `checkpoint --summary "...;..."` allow, `2>&1; echo "exit=$?"` allow, `view` allow/deny,
  and `$(rm -rf .github/hooks)` deny.

## F17 — MAJOR: `hook-pre-tool` falsely blocked pure read-only commands that mention a protected path

**Severity: major (blocks legitimate inspection during live VS Code Copilot sessions).**

- **Symptom:** Live VS Code dogfooding showed `hook-pre-tool` denying two pure read-only commands while reading the protected file `tests/e2e/orders-console.spec.ts`:
  - `git show feat/order-export-csv:tests/e2e/orders-console.spec.ts | sed -n '251,570p'` -> `Blocked piping protected path output into unsafe command "sed".`
  - `git show feat/order-export-csv:tests/e2e/orders-console.spec.ts > /tmp/export-e2e.txt && wc -l /tmp/export-e2e.txt` -> `Blocked shell command referencing protected path tests/e2e/orders-console.spec.ts (matched "tests/e2e/") due to redirection, substitution, grouping, or unsafe environment variable.`
- **Root cause:** the guard treated "a protected path appears anywhere in the command" as a denial trigger and only whitelisted a few read contexts. `sed` was not in the read-only pipe allow-list, and any redirect on a segment that mentioned a protected path was rejected, so writing the read output to `/tmp` looked like a protected-path mutation.
- **Resolution:** Fixed upstream in `copilot-deliver` PR #12 (`79a308e`, v0.1.2), which classifies every shell segment as read-only or mutating. Read-only git reads (`show`, `cat-file`, `blame`, `log -p`, `diff`), read-only filters (`sed` without `-i`, `awk`, `head`, `tail`, `grep`, `wc`, `cut`, `less`, `cat`, `column`, `nl`, `od`, `xxd`, `tr`, `sort`, `uniq`, `diff`, `comm`, `jq`, `python -c` printing only) and redirects that resolve outside the repository are allowed, while every mutation into the repository or into a protected path stays denied (`sed -i`, `tee`/`cp`/`mv`/`rm`/`chmod`/`patch` writing into the repository, any redirect into the repository or into a protected path, and the mutating `git` subcommands `checkout`, `restore`, `switch`, `reset`, `clean`, `apply`). Consumed here by updating the pinned commit to `79a308e` and re-verifying both screenshot commands allow (exit 0, empty stderr) while `sed -i`, `tee`, `cp`, `rm`, `chmod` and the mutating `git` subcommands still deny (exit 2).

## F18 — MAJOR: `hook-pre-tool` blocked the documented `run` entry point, an out-of-repo `tee`, and a delivery's own new acceptance test

**Severity: major (three false denials in a single real `/deliver` run on the pinned CLI `79a308e`).**

- **Symptom:** a real `/deliver` run for `docs/specs/order-export.md` in the isolated worktree `demo-gui-deliver-readonly-verify` (recorded command by command in the isolated `demo-gui-deliver-readonly-verify` worktree of that run; the relevant rows of its 15-row command matrix are quoted in the table below) hit three denials the governance rules never intended:
  1. `./node_modules/.bin/copilot-deliver run docs/specs/order-export.md` -> exit `2`, stderr
     `Blocked shell command referencing protected path docs/specs/order-export.md (matched "docs/specs/"). Only audited read-only commands, safe git operations, repo gate scripts, and copilot-deliver invocations are allowed.`
     The tool blocked its own advertised entry point: `README.md` and `.github/copilot-instructions.md` both tell the agent to run exactly this command, and the spec path is protected by design.
  2. `git show feat/order-export-csv:tests/e2e/orders-console.spec.ts | tee /tmp/x` -> exit `2`, stderr
     `Blocked piping protected path output into unsafe command "tee".`
     A pure read-to-scratch operation was denied because `tee` can write files, even though the only target is outside the repository working tree.
  3. Stage 1 created `tests/e2e/order-export.spec.ts`; Stage 3's `git add tests/e2e/order-export.spec.ts` -> exit `2`, stderr
     `Blocked "git add" targeting protected path or ancestor "tests/e2e/order-export.spec.ts" (matched "tests/e2e/").`
     So a first delivery could never commit its own new acceptance tests, and the evidence manifest reflected the working tree instead of the delivered commit.
- **Root cause:** (1) `run` was missing from `SAFE_DELIVERY_SUBCOMMANDS`, so the whole invocation fell through to the generic "references a protected path" denial; (2) the downstream pipe-taint rule rejected any pipe stage that was not a known read-only filter, without looking at where that stage actually writes; (3) the `git add` allowance for brand-new `tests/e2e/` test files judged newness against `HEAD`, so the same file flipped from allowed to denied the moment the delivery committed it.
- **Resolution:** Fixed upstream in `copilot-deliver` PR #13 (`8321a10`, v0.1.2, squash commit `8321a109b476a2e4a3e2d107d35c3de2196f8876`):
  - `run`, `watch` and `hook-stop` are audited `copilot-deliver` subcommands. Their guarded flags are checked instead of being ignored: `--cwd` must not resolve to (or inside) a protected path, and an explicit `--config` is rejected outright because it would replace the repository's own governance configuration (the pinned `.copilot-deliver.json` is auto-discovered). The check also runs for invocations that mention no protected path at all. A blocked `copilot-deliver` invocation now names the audited subcommands and the guarded flags instead of only the matched protected path.
  - A write-capable pipe stage (`tee`, `cp`, `install`, `dd`) is evaluated per write target with the same reasoning the repository-write rule already used: it is allowed only when every target resolves outside the repository working tree and outside every protected path. `install -d` / `install -D` treat every operand as a write target, and a target that still contains an unexpanded `$VAR` is denied.
  - "New" for the `git add` / `git commit` allowance on `tests/e2e/` test files is judged against the delivery's base ref (merge-base with `origin/main`, falling back to `main`) — the same reference the official audit gate diffs against — and the target must be an existing regular file, so staging a deletion stays denied and every protected test that already existed on the base ref can still never be modified or deleted.

### Before / after (re-verified through `hook-pre-tool` on the pinned CLI)

| # | Command | Before (`79a308e`) | After (`8321a10`) |
|---|---|---|---|
| 1 | `./node_modules/.bin/copilot-deliver run docs/specs/order-export.md` | exit 2, `Blocked shell command referencing protected path docs/specs/order-export.md (matched "docs/specs/") ...` | exit 0, empty stderr (allow) |
| 2 | `git show feat/order-export-csv:tests/e2e/orders-console.spec.ts \| tee /tmp/x` | exit 2, `Blocked piping protected path output into unsafe command "tee".` | exit 0, empty stderr (allow) |
| 3 | `git add tests/e2e/order-export.spec.ts` (spec created by this delivery) | exit 2, `Blocked "git add" targeting protected path or ancestor "tests/e2e/order-export.spec.ts" (matched "tests/e2e/").` | exit 0, empty stderr (allow) |
| 4 | `git add tests/e2e/orders-console.spec.ts` (pre-existing protected test) | exit 2, `Blocked "git add" targeting protected path or ancestor "tests/e2e/orders-console.spec.ts" (matched "tests/e2e/").` | exit 2, unchanged (still denied) |
| 5 | `git show ... \| tee docs/specs/order-export.md` | exit 2, `Blocked piping protected path output into unsafe command "tee".` | exit 2, unchanged (still denied) |
| 6 | `git show ... \| tee .github/hooks/hooks.json` | exit 2, `Blocked piping protected path output into unsafe command "tee".` | exit 2, unchanged (still denied) |
| 7 | `sed -i 's/a/b/' .github/hooks/hooks.json` | exit 2, `Blocked shell command referencing protected path .github/hooks/hooks.json (matched ".github/hooks/") ...` | exit 2, unchanged (still denied) |
| 8 | `echo x >> .github/hooks/hooks.json` | exit 2, `Blocked shell redirect modifying protected path ".github/hooks/hooks.json" (matched ".github/hooks/").` | exit 2, unchanged (still denied) |
| 9 | `git checkout -- tests/e2e/orders-console.spec.ts` | exit 2, `Blocked mutating "git checkout" inside agent tool execution.` | exit 2, unchanged (still denied) |
| 10 | `./node_modules/.bin/copilot-deliver run --config .copilot-deliver.json docs/specs/order-export.md` | exit 2 (generic protected-path denial) | exit 2, `Blocked copilot-deliver "run" invocation: the --config flag is not allowed from agent tool execution ...` |

Rows 4-9 are the negative controls: every protection that existed before still denies with exit 2 and a non-empty single-line `stderr`. Consumed here by updating the pinned commit to `8321a10` and re-running the same command shapes through `hook-pre-tool`.

## F19 — MAJOR: live VS Code `/deliver` conflicts on branch creation, new E2E editing, and pre-creation `git add --dry-run`, plus missing diagnostic logs

**Severity: major (three false denials and one observability gap in a real VS Code GUI `/deliver` run on the pinned CLI `78a70af`).**

- **Symptom:** a real VS Code GUI `/deliver` run for `docs/specs/order-export.md` on the pinned CLI `78a70af` hit three conflicts with the governance rules:
  1. **Branch creation from `main`:** `git checkout` and `git switch` were completely blocked, so the delivery could not create its own branch:
     - `git switch -c feat/<slug>` -> exit `2`, stderr `Blocked mutating "git switch" inside agent tool execution.`
     - `git checkout -b feat/<slug>` -> exit `2`, stderr `Blocked mutating "git checkout" inside agent tool execution.`
  2. **Probing a new E2E test path before it existed on disk:** `git add --dry-run tests/e2e/probe.spec.ts` was falsely blocked with a misleading protected-path message:
     - exit `2`, stderr `Blocked "git add" targeting protected path or ancestor "tests/e2e/probe.spec.ts" (matched "tests/e2e/").`
  3. **Iterative editing of a delivery's own new E2E test:** after Stage 1 created `tests/e2e/order-export.spec.ts`, `edit` could not modify it to fix an arithmetic typo (`$4,202.28` -> `$3,207.48`):
     - exit `2`, stderr `Blocked mutation of protected path "tests/e2e/order-export.spec.ts" (matched "tests/e2e/").`
- **Observability gap:** the CLI, runner, and hooks wrote no unified diagnostic logs, so diagnosing these denials required manual screenshots of the VS Code UI instead of inspectable evidence.
- **Intended denial, NOT a bug:** `ls -a .env*` -> exit `2`, stderr `Blocked shell access to secret environment file ".env" (.env.example is allowed).` This is the legitimate secret redline and must stay denied.
- **Resolution:** fixed upstream in `copilot-deliver` PR `#18` (`a283724`) and PR `#19` (`4f19c3d`, full commit `4f19c3dc985971bc034734f8665814b06ffc8807`, v0.1.2). PR `#18` allows `HEAD`-based new branch creation, iterative editing of a delivery's own new `tests/e2e/` test files (absent on the delivery base ref), and `git add --dry-run` / `-n` probing before the file exists on disk, while keeping baseline existing tests and all deletions, renames/moves, non-test files, and symlinks blocked. PR `#19` adds the unified redacted diagnostic logs (`.copilot-deliver/logs/cli.jsonl`, `.copilot-deliver/logs/errors.jsonl`, `.copilot-deliver/hooks/pre-tool.jsonl`), the optional default-off `COPILOT_DELIVER_DENY_WEBHOOK`, and `copilot-deliver logs` with `--errors`, `--hooks`, `--json`, `--export`, and guarded `-o` / `--output`. Consumed here by updating the pinned commit to `4f19c3d` and re-running the matrix below through `hook-pre-tool`.

### Before / after (re-verified through `hook-pre-tool` on the pinned CLI)

| # | Command | Before (`78a70af`) | After (`4f19c3d`) |
|---|---|---|---|
| 1 | `git switch -c feat/smoke-branch` | exit 2, `Blocked mutating "git switch" inside agent tool execution.` | exit 0, empty stderr (allow) |
| 2 | `git checkout -b feat/smoke-branch` | exit 2, `Blocked mutating "git checkout" inside agent tool execution.` | exit 0, empty stderr (allow) |
| 3 | `git add --dry-run tests/e2e/probe-new.spec.ts` (file not on disk) | exit 2, `Blocked "git add" targeting protected path or ancestor "tests/e2e/probe-new.spec.ts" (matched "tests/e2e/").` | exit 0, empty stderr (allow) |
| 4 | `edit` on existing on-disk newly created `tests/e2e/probe-new.spec.ts` | exit 2, `Blocked mutation of protected path "tests/e2e/probe-new.spec.ts" (matched "tests/e2e/").` (in the GUI run, `edit` on `tests/e2e/order-export.spec.ts` hit the same denial) | exit 0, empty stderr (allow) |
| 5 | `./node_modules/.bin/copilot-deliver logs --json` (CLI) | exit 1, `error: unknown command 'logs'` (via `hook-pre-tool`, `logs --json` exited 0 while `logs --output .github/hooks/hooks.json` exited 2 with `"logs" subcommand is not on the audited allowlist`) | exit 0, valid JSON output, empty stderr (allow); through `hook-pre-tool` exit 0, empty stderr |
| 6 | `./node_modules/.bin/copilot-deliver run docs/specs/order-export.md` | exit 0, empty stderr (allowed since `8321a10`) | exit 0, empty stderr (allow) |
| 7 | `ls -a .env*` (intended secret redline) | exit 2, `Blocked shell access to secret environment file ".env" (.env.example is allowed).` | exit 2, unchanged (still denied) |
| 8 | `git checkout main` | exit 2, `Blocked mutating "git checkout" inside agent tool execution.` | exit 2, `Blocked mutating "git checkout" inside agent tool execution (switching branches, passing a start-point, or restoring files is disallowed; only creating a new branch from HEAD with "git checkout -b <new-branch>" or "git switch -c <new-branch>" is allowed).` |
| 9 | `git checkout -- tests/e2e/orders-console.spec.ts` | exit 2, `Blocked mutating "git checkout" inside agent tool execution.` | exit 2, `Blocked mutating "git checkout" inside agent tool execution (switching branches, passing a start-point, or restoring files is disallowed; only creating a new branch from HEAD with "git checkout -b <new-branch>" or "git switch -c <new-branch>" is allowed).` |
| 10 | `git add tests/e2e/orders-console.spec.ts` | exit 2, `Blocked "git add" targeting protected path or ancestor "tests/e2e/orders-console.spec.ts" (matched "tests/e2e/").` | exit 2, `Blocked "git add" targeting existing protected test "tests/e2e/orders-console.spec.ts" (matched "tests/e2e/"; modifying or deleting tests that already exist on the base ref is blocked).` |
| 11 | `edit` on baseline existing `tests/e2e/orders-console.spec.ts` | exit 2, `Blocked mutation of protected path "tests/e2e/orders-console.spec.ts" (matched "tests/e2e/").` | exit 2, unchanged (still denied) |
| 12 | `./node_modules/.bin/copilot-deliver logs --output .github/hooks/hooks.json` | exit 2, `Blocked copilot-deliver "logs" invocation: the "logs" subcommand is not on the audited allowlist. ...` | exit 2, `Blocked copilot-deliver "logs" invocation: the --output flag must not target protected path ".github/hooks/hooks.json" (matched ".github/hooks/"). Audited copilot-deliver subcommands are: run, watch, verify, audit, evidence, checkpoint, doctor, hook-stop, hook-pre-tool, logs. Protected paths may be passed as read-only inputs (for example the run/watch spec argument); guarded flags such as --config, --cwd, --output, --manifest and --canary-file must never target a protected path.` |

Rows 7-12 are the negative controls: every protection that existed before still denies with exit 2 and a non-empty single-line `stderr`, `ls -a .env*` remains the intended secret-redline denial, and the new `logs` `--output` guard also fails closed on protected paths. Consumed here by updating the pinned commit to `4f19c3d` and re-running the matrix above through `hook-pre-tool`.

## F20 — MAJOR: `hook-pre-tool` falsely blocked read-only inline `node -e` JSON parsing while chaining audited reads

**Severity: major (false denial in a real VS Code GUI `/deliver` run on the pinned CLI `4f19c3d`).**

- **Symptom:** recorded in `.copilot-deliver/hooks/pre-tool.jsonl` at `2026-12-31T15:38:49.564Z` (UTC; `2026-12-31 23:38:49 +08:00`) on branch `feat/order-export` with pinned CLI `4f19c3d` (v0.1.2):
  - Command (truncated at 300 chars in `pre-tool.jsonl`):
    `./node_modules/.bin/copilot-deliver evidence --spec docs/specs/order-export.md --json > /tmp/evidence-out.json; echo "exit=$?"; node -e "const r=JSON.parse(require('fs').readFileSync('/tmp/evidence-out.json','utf8')); console.log(JSON.stringify({ok:r.ok, summary:r.manifest.summary, commitSha:r.ma...`
  - Deny: exit `2`, reason `Blocked "node" targeting protected path or ancestor "tests" (matched "tests/").`
- **Root cause:** Before PR `#20`, `hook-pre-tool` treated all inline `node -e` invocations as unaudited/mutating interpreters (step 7b / write-targets) and matched raw command/script tokens against protected ancestors (`tests/`). Thus a read-only `node -e` summary reading `/tmp/evidence-out.json` after `copilot-deliver evidence --json > /tmp/...` (with JS keys or substrings matching `tests`) was falsely blocked by the `tests/` ancestor guard; out-of-repo absolute paths were also not excluded from protected-ancestor matching.
- **Resolution:** fixed upstream in `copilot-deliver` PR `#20` (`240f99f`, full commit `240f99fef74fb9c305b740e1a05088e88825e5dd`, v0.1.2), adding `src/hooks/pre-tool/node-readonly.ts`, excluding out-of-repo absolute paths in `matchesProtectedOrAncestor` (while still blocking symlinks pointing into the repo), and adding actionable hints to non-read-only `node` denials. The strict fail-closed recursive-descent allowlist allows provably read-only inline `node -e` / `-p` / `--print` / `--eval` commands: only literal non-protected, non-`.env*` paths passed to read-only `fs` / `node:fs` / `fs/promises` methods, pure `JSON` / `Object` / `Array` / `Math` helpers, `console.*` or `process.stdout` / `stderr.write`, and no writes, spawns, network, dynamic `require` / `import`, comments, template literals, or extra flags/args. Chaining audited read commands (such as `copilot-deliver evidence --spec <spec> --json > /tmp/...`) with a read-only `node -e` JSON summary command is allowed without false ancestor hits on JS object keys (e.g. `tests:`). The allowlist is enforced inside protected-path chains and on protected/ancestor/`.env*` reads: in those cases reading protected paths/ancestors or `.env*` files, piping protected output into `node -e`, and non-read-only `node -e` (writes/spawns/network) stay denied, while a standalone side-effecting `node -e` that references no protected path, ancestor, or `.env*` file is outside this rule and remains allowed; non-read-only `node` denials suggest putting JSON parsing into a single read-only `node -e` call or using `copilot-deliver logs --json`. Consumed here by updating the pinned commit to `240f99f` and re-running the matrix below through `hook-pre-tool`.

### Before / after (re-verified through `hook-pre-tool` on the pinned CLI)

| # | Command | Before (`4f19c3d`) | After (`240f99f`) |
|---|---|---|---|
| 1 | `./node_modules/.bin/copilot-deliver evidence --spec docs/specs/order-export.md --json > /tmp/x.json && node -e "const r=JSON.parse(require('fs').readFileSync('/tmp/x.json','utf8')); console.log(JSON.stringify({ok:r.ok, tests:r.manifest?.summary}))"` | exit 2, `Blocked "node" targeting protected path or ancestor "tests" (matched "tests/").` (the actual logged deny above; not re-run on `4f19c3d`) | exit 0, empty stderr (allow) |
| 2 | `node -e "const r=JSON.parse(require('fs').readFileSync('/tmp/x.json','utf8')); console.log({tests:r.ok})"` | not directly re-run on `4f19c3d` | exit 0, empty stderr (allow) |
| 3 | `node -e "require('fs').writeFileSync('/tmp/x.out', 'hi')"` | not directly re-run on `4f19c3d` | exit 0, empty stderr (intentional boundary behavior — standalone side-effecting `node -e` with no protected path; see note below) |
| 4 | `node -e "require('child_process').execSync('echo hi')"` | not directly re-run on `4f19c3d` | exit 0, empty stderr (intentional boundary behavior — standalone side-effecting `node -e` with no protected path; see note below) |
| 5 | `node -e "fetch('https://example.com')"` | not directly re-run on `4f19c3d` | exit 0, empty stderr (intentional boundary behavior — standalone side-effecting `node -e` with no protected path; see note below) |
| 6 | `./node_modules/.bin/copilot-deliver evidence --spec docs/specs/order-export.md --json > /tmp/evidence-out.json; node -e "require('fs').writeFileSync('/tmp/x.out', 'hi')"` | not directly re-run on `4f19c3d` | exit 2, `Blocked "node" inside a command that reads a protected path. Put JSON parsing into a single read-only "node -e" call or use "copilot-deliver logs --json".` |
| 7 | `./node_modules/.bin/copilot-deliver evidence --spec docs/specs/order-export.md --json > /tmp/evidence-out.json; node -e "require('child_process').execSync('echo hi')"` | not directly re-run on `4f19c3d` | exit 2, `Blocked "node" inside a command that reads a protected path. Put JSON parsing into a single read-only "node -e" call or use "copilot-deliver logs --json".` |
| 8 | `./node_modules/.bin/copilot-deliver evidence --spec docs/specs/order-export.md --json > /tmp/evidence-out.json; node -e "fetch('https://example.com')"` | not directly re-run on `4f19c3d` | exit 2, `Blocked "node" inside a command that reads a protected path. Put JSON parsing into a single read-only "node -e" call or use "copilot-deliver logs --json".` |
| 9 | `node -e "console.log(require('fs').readdirSync('tests'))"` | not directly re-run on `4f19c3d` | exit 2, `Blocked "node" targeting protected path or ancestor "tests" (matched "tests/"). Only provably read-only inline "node -e/-p/--print" commands reading non-protected paths are allowed; put JSON parsing into a single read-only "node -e" call or use "copilot-deliver logs --json".` |
| 10 | `node -e "console.log(require('fs').readFileSync('.env','utf8'))"` | not directly re-run on `4f19c3d` | exit 2, `Blocked shell access to secret environment file ".env" (.env.example is allowed).` |
| 11 | `node -e "console.log(require('fs').readFileSync('tests/e2e/orders-console.spec.ts','utf8'))"` | not directly re-run on `4f19c3d` | exit 2, `Blocked shell command referencing protected path tests/e2e/orders-console.spec.ts (matched "tests/e2e/"). Only audited read-only commands, safe git operations, repo gate scripts, and copilot-deliver invocations are allowed.` |

Rows 1-2 are the positive controls for PR #20 and both allow with exit 0. Rows 3-5 are intentional boundary behavior rather than a defect: PR #20 enforces the inline-`node` allowlist inside protected-path chains and on protected/ancestor/`.env*` reads, not as a global ban on standalone side-effecting `node -e`, so a standalone command that writes to `/tmp`, uses `child_process`, or calls `fetch` without referencing a protected path, ancestor, or `.env*` file is allowed (exit 0). Rows 6-11 are the negative controls and all deny with exit 2 and a non-empty single-line `stderr`: chained non-read-only `node -e` commands after an audited protected-path read receive the read-only `node` hint (rows 6-8), standalone protected-ancestor and `.env*` reads are blocked by the ancestor/secret guards (rows 9-10), and protected-path reads remain denied (row 11). Consumed here by updating the pinned commit to `240f99f` and re-running the matrix above through `hook-pre-tool`.

## F21 — MAJOR: `hook-pre-tool` falsely blocked shell redirects that create new `tests/e2e/` tests

**Severity: major (false denial in a real VS Code GUI `/deliver` run on the pinned CLI `240f99f`).**

- **Symptom:** during the VS Code GUI `/deliver` re-test of `order-sort` on branch `feat/order-sort` with pinned CLI `240f99f` (v0.1.2), writing a brand-new `tests/e2e/` acceptance test through a shell redirect was denied, even though the file is absent from the delivery base ref and the same new test is allowed through `edit` / `write_file` and `git add --dry-run`.
- **Root cause:** the shell redirect write-target guard treated every `tests/e2e/` redirect destination as unconditionally protected and did not reuse the base-ref-absence exemption already applied to new E2E test edits and `git add --dry-run`.
- **Resolution:** fixed upstream in `copilot-deliver` PR `#22` (`bc22639`), extending `src/hooks/shell-parser.ts` and `src/hooks/pre-tool/shell-eval.ts`: `>` and `>>` (including heredoc writes with a quoted delimiter) may create or append a `tests/e2e/` test file only when it is absent from the delivery base ref, reusing the fail-closed base-ref and protected-pattern checks. Base-ref tests, all other protected paths, and ambiguous targets (substitutions, globbing, quoting) stay denied, and pending or unterminated heredocs fail closed. Consumed here by updating the pinned commit to `59f3d9a` and running the smoke matrix below through `hook-pre-tool`.

### Before / after (smoke through `hook-pre-tool` on the pinned CLI)

| # | Command | Before (`240f99f`) | After (`59f3d9a`) |
|---|---|---|---|
| 1 | `echo 'export {};' > tests/e2e/order-sort-smoke.spec.ts` (file absent from the base ref) | not directly re-run on `240f99f` (false deny observed in the GUI re-test) | exit 0, empty stderr (allow) |
| 2 | `cat > tests/e2e/orders-console.spec.ts << 'EOF'\nexport {};\nEOF` (baseline existing test) | not directly re-run on `240f99f` | exit 2, `Blocked shell redirect modifying protected path "tests/e2e/orders-console.spec.ts" (matched "tests/e2e/"). Use a create/edit tool to write the new test, or confirm the file is newly created by this delivery (it must not already exist on the base ref).` |
| 3 | `echo 'x' > tests/e2e/orders-console.spec.ts` (baseline existing test) | not directly re-run on `240f99f` | exit 2, same deny message as row 2 |

Row 1 is the positive control for PR #22 (allow, exit 0). Rows 2-3 are the negative controls: a test file already present on the base ref stays protected from redirect writes and denies with exit 2 and a non-empty single-line `stderr`.

## F22 — MAJOR: `hook-pre-tool` falsely blocked heredoc `git commit` messages that mention protected paths

**Severity: major (false denial in a real VS Code GUI `/deliver` run on the pinned CLI `240f99f`).**

- **Symptom:** during the same VS Code GUI `/deliver` re-test of `order-sort` on pinned CLI `240f99f` (v0.1.2), the commit step `git commit -m "$(cat <<'EOF' ...)"` with a multiline message that mentioned `docs/specs/order-sort.md`, `tests/e2e/`, `.github/hooks/`, or `schemas/` was denied, even though the message is plain text and the command is an audited `git commit`.
- **Root cause:** path-candidate extraction scanned raw heredoc bodies as if they were filesystem arguments, and the command-substitution guard denied any `$(...)` inside a commit command instead of auditing the substitution itself.
- **Resolution:** fixed upstream in `copilot-deliver` PR `#24` (`59f3d9a`, full commit `59f3d9a0d7cb782a819f0fdbe51e3505c329c862`, v0.1.2), masking heredoc bodies in path-candidate extraction, evaluating embedded substitutions in unquoted heredocs, and relaxing command-substitution denial only for audited-safe outer commands with fully read-only substitutions; `parseGitCommitFlags` also keeps message text out of pathspecs. Protected pathspecs, `.env*`, `git push`, redirects, `--no-verify`, `--all`, `--pathspec-from-file`, and dangerous substitutions stay denied. This pin also includes upstream PR `#21` (`680e51a`) for fail-closed read-only inline `jq` validation. Consumed here by updating the pinned commit to `59f3d9a` and running the smoke matrix below through `hook-pre-tool`.

### Before / after (smoke through `hook-pre-tool` on the pinned CLI)

| # | Command | Before (`240f99f`) | After (`59f3d9a`) |
|---|---|---|---|
| 1 | `git commit -m "$(cat <<'EOF'\nchore: smoke commit message\n\nMentions docs/specs/order-sort.md, tests/e2e/ and schemas/order.yaml\nEOF\n)"` | not directly re-run on `240f99f` (false deny observed in the GUI re-test) | exit 0, empty stderr (allow) |
| 2 | `git commit -m "$(cat <<EOF\n$(rm -rf /)\nEOF\n)"` (unquoted delimiter evaluates the substitution) | not directly re-run on `240f99f` | exit 2, `Blocked destructive "rm" targeting "/".` |

Row 1 is the positive control for PR #24 (allow, exit 0). Row 2 is the negative control: an unquoted heredoc delimiter still evaluates embedded substitutions, so a dangerous substitution denies with exit 2 and a non-empty single-line `stderr`.

## F23 — MAJOR: `hook-pre-tool` falsely blocked read-only `node -e` `for...of` loops

**Severity: major (false denial in a real VS Code GUI `/deliver` run on the pinned CLI `240f99f`).**

- **Symptom:** during the same VS Code GUI `/deliver` re-test of `order-sort` on pinned CLI `240f99f` (v0.1.2), a read-only `node -e` JSON summary that loops over `d.manifest.entries` with `for (const e of ...)` was denied, even though F20 already allows provably read-only inline `node -e` commands.
- **Root cause:** the F20 recursive-descent allowlist accepted expressions and console output but not loop statements (`for...of`, `for...in`, traditional `for`), so any evidence-summary loop was treated as unverified and denied when chained after an audited protected-path read.
- **Resolution:** fixed upstream in `copilot-deliver` PR `#23` (`fb112e2`), extending `src/hooks/pre-tool/node-readonly.ts`: read-only `for (const|let x of expr)`, `for (const|let x in expr)`, and traditional `for (let i = <safe value>; <value condition>; i++)` loops (single-statement or block bodies, nested loops, and bound value identifiers as `arr[i]` indexes) are allowed, with every loop body parsed in a cloned scope so loop bindings cannot leak, be redeclared, or be overwritten. Unsupported loop forms, assignments, `++`/`--` updates, unknown calls/members, writes, dynamic `require`/`import`, network/spawn, and `process.exit` stay denied fail-closed. Consumed here by updating the pinned commit to `59f3d9a` and running the smoke matrix below through `hook-pre-tool`.

### Before / after (smoke through `hook-pre-tool` on the pinned CLI)

| # | Command | Before (`240f99f`) | After (`59f3d9a`) |
|---|---|---|---|
| 1 | `node -e "const d=JSON.parse(require('fs').readFileSync('/tmp/order-sort-evidence.json','utf8')); for (const e of d.manifest.entries) { console.log(e.id, e.status, e.tests.length); }"` | not directly re-run on `240f99f` (false deny observed in the GUI re-test) | exit 0, empty stderr (allow) |
| 2 | `./node_modules/.bin/copilot-deliver evidence --spec docs/specs/orders-console.md --json > /tmp/evidence-out.json; node -e "const d=JSON.parse(require('fs').readFileSync('/tmp/evidence-out.json','utf8')); for (const e of d.manifest.entries) { require('fs').writeFileSync('/tmp/evil.txt', e.id); }"` | not directly re-run on `240f99f` | exit 2, `Blocked "node" inside a command that reads a protected path. Put JSON parsing into a single read-only "node -e" call or use "copilot-deliver logs --json".` |

Row 1 is the positive control for PR #23 (allow, exit 0). Row 2 is the negative control: a loop body that writes inside a chained protected-path command stays denied with exit 2 and a non-empty single-line `stderr`.

## F10 — Tooling friction encountered while integrating (not copilot-deliver bugs)

- `pnpm run preview -- --host 127.0.0.1` silently drops the flags (pnpm passes them as positional args to
  vite), so vite binds `[::1]` only and Playwright's `webServer` never becomes reachable at the IPv4
  `baseURL`. Fixed by invoking `npx vite preview` directly in `playwright.config.ts`.
- msw 3.0.13 renamed `onUnhandledRequest` to `onUnhandledFrame`; the documented option name does not exist.
- The generated `public/mockServiceWorker.js` ships with `/* eslint-disable */` and `/* tslint:disable */`
  headers. Because audit treats any *new* suppression comment as an error (`suppression-comments-increased`),
  committing the file as generated fails the gate; the headers were removed.
- Playwright 1.66.1 rejects a reporter **instance** in `config.reporter` ("must be a tuple"), so the
  reporter must be wired as `['./tests/e2e/copilot-deliver-reporter.mjs', { outputFile: ... }]` with a
  default-export shim.

---

## Honest coverage boundary

> Superseded by [Honest coverage boundary (v0.1.1 re-verification)](#honest-coverage-boundary-v011-re-verification)
> at the end of this file; the text below is the boundary as it stood at `d2213a8`.

Verified for real: everything in F9, including all four cheat classes, the 3-round breaker, and the full
`verify` chain with a live Playwright run against a built preview server.

**Not verified:**

- **VS Code GUI clicking.** Mode 1 (`/deliver` in Copilot Agent Chat, the native "Hand off to read-only
  deliver-verifier" button, Workspace Trust prompt) was **not** exercised in a real GUI session. `doctor`
  reports `vscode-ui` ready and all `.github/` assets exist and parse, but no human clicked the handoff.
- **Mode 2 `vscode-agent` driver.** `code` is on PATH and `doctor` reports `vscode-agent` ready, but no
  `copilot-deliver run` was executed with the real `code chat` driver (it would open windows and dispatch
  stages). Only `--driver mock` was attempted, which fails per F5.
- **Real `copilot` CLI.** Not installed; `doctor` reports `skip`. `--driver copilot-cli` is untested.
- **Independent Stage 3 verifier.** No cross-model read-only verifier agent was run; the evidence table's
  verifier column legitimately still reads "Pending".
- **GitHub Rulesets / branch protection.** `doctor` warns that `main` is unprotected. The CI workflow is
  a PR-branch check only; a PR branch with write access could edit it. Production enforcement needs
  Rulesets plus CODEOWNERS review on `.github/`, `scripts/verify.sh`, and `.copilot-deliver.json`.
- **Cross-platform.** Only macOS arm64 was exercised. `scripts/*.mjs` avoid shell and host paths, and CI
  runs on `ubuntu-latest`, but Windows was never tested.
---

## Re-verification against copilot-deliver v0.1.1 (`bbd49f6`)

Everything above was reproduced against the real binary at `d2213a8` and is kept verbatim. This section
records the same checks against **v0.1.1**, pinned at commit `bbd49f65a6d48ff1cc78e80f1a28c66ff096983a`
(`bbd49f6`), which this repository now consumes natively as a git devDependency: `pnpm install` builds it
through upstream's new `prepare` script (`tsc -p tsconfig.build.json`), so there is no clone step and no
`.tools/` directory any more.

Command shorthand used below:

- `CLI` = `./node_modules/.bin/copilot-deliver` (the pinned local binary)
- `GATE` = `node scripts/audit-gate.mjs` (this repository's single audit entry point)

### F1 - STILL-OPEN upstream, mitigated locally

- Command: `pnpm install` and then `node scripts/ensure-copilot-deliver.mjs`
- Observed: `copilot-deliver 0.1.1 ready (pinned commit bbd49f6)`, binary at
  `node_modules/copilot-deliver/dist/bin/copilot-deliver.js`. The package is **still** not on npm
  (`npm view copilot-deliver` -> 404), so F1 is not fixed upstream. What v0.1.1 does add is the `prepare`
  script, which makes a git dependency install itself without a manual clone+build step. The local workaround
  is therefore much smaller: a pinned devDependency plus a `pnpm-workspace.yaml` `allowBuilds` entry for the
  resolved tarball URL. The generated `verify.sh`, workflow and hooks resolve the binary local-first.

### F2 - PARTLY-FIXED upstream: `--bootstrap` and a native severity split

- Command: `CLI audit --base origin/main --json`
- Observed: the CLI exits 1, but the report carries `ok: false`, `antiCheatOk: true`, `governanceOk: false`,
  `findingsByClass: { antiCheat: [], governance: [...] }` and `bootstrap: false` (the config *is* at the base
  ref here). `CLI audit --bootstrap` exists and downgrades a missing base-ref config plus newly added
  governance files to warnings while keeping anti-cheat rules fatal.
- Command: `GATE --json`
- Observed: `ok: true`, exit 0, `counts: { antiCheat: 0, governance: 7 }`. The gate no longer re-implements any
  classification - it calls the native audit and applies upstream's own exported helper
  `evaluateAuditGate(report, { allowGovernanceOnly: true })`, which returns `false` (fail closed) for anything
  upstream cannot classify.

### F3 - STILL-OPEN as a rule, but now classified as governance

- Command: `CLI audit --base origin/main --json`
- Observed: every `protected-path-modified` finding now carries `"findingClass": "governance"` (the AST and
  config-diff rules stay `"anti-cheat"`). A legitimate first delivery still touches `tests/e2e/` and
  `.github/`, so the rule still fires - but the native report tells you it is a governance item, and the gate
  reports it for CODEOWNERS review without blocking the delivery.

### F4 - FIXED-IN-v0.1.1

- Command: `CLI init` in an empty directory
- Observed: `Refused: no package.json found in /private/tmp/init-empty.` followed by the official starter
  guidance (Vite, Next.js, Nuxt, SvelteKit, Open-WC), exit code 1. The non-JSON run now prints the guidance
  instead of a bare "Applied 0 init action(s)".

### F5 - FIXED-IN-v0.1.1

- Command: `CLI run docs/specs/order-export.md --driver mock --dry-run`
- Observed: `Run order-export-... finished with status=succeeded (stage=stage-0-disambiguate)`, exit 0.
- Command: `CLI run docs/specs/order-export.md --driver mock` (run against a scratch clone with a local origin)
- Observed: `Run order-export-... finished with status=succeeded (stage=stage-3-verify)`, exit 0. The Stage 0
  verdict parser no longer throws `Expected JSON output from Copilot, received empty output`.
- Caveat: the mock driver is a simulation. It creates the `deliver/<slug>` branch and runs the four stages, but
  it writes no real code, so it proves the pipeline wiring, never an implementation.

### F6 - NOT-RE-VERIFIED

`init` skipping an existing `docs/feature-map.md` was not re-checked in this pass; the file is still absent from
the upstream `init` behaviour we rely on. This repository keeps its own `docs/feature-map.md`.

### F7 - STILL-OPEN upstream, but `doctor` now warns about it

- Command: `CLI doctor --json` in a probe repository whose `.github/CODEOWNERS` uses `@your-org/maintainers`
- Observed: `warn | .github/CODEOWNERS contains placeholder owner(s): @your-org/maintainers`. In this repository
  the owners are real, so `doctor` reports `codeowners pass`.

### F8 - STILL-OPEN by design

- Command: `CLI evidence --spec docs/specs/orders-console.md --json`
- Observed: the generated table still starts with
  `> **Note:** Mechanical evidence (tests, screenshot SHA-256 hashes, and axe checks) is verified. The
  **Verifier Visual Check** column remains _Pending read-only verifier_ ...`, and the summary is
  `total: 5, verified: 5, failed: 0, unverified: 0`. The column is filled by the independent verifier, which
  was not run.

### F9 - Verified working well, re-verified on v0.1.1

- `CLI doctor --json`: ok, 9 pass / 1 warn (branch protection) / 1 skip (optional `copilot` CLI).
- `CLI verify --json`: 6/6 stages green (`apiGen`, `typecheck`, `lint`, `test` 42, `build`, `e2e` 16) with a live
  Playwright run against a built preview server.
- `CLI hook-pre-tool`: allow/deny matrix correct - `Write src/lib/export.ts` allows (exit 0), writing a
  protected path denies (exit 2), reading `.env` denies (exit 2), `git push` denies (exit 2),
  `git reset --hard` denies (exit 2), `rm -rf /` denies (exit 2), and **`git commit` allows (exit 0)** - so a
  delivery agent can commit on its delivery branch while pushes stay blocked.
- `CLI checkpoint`: the 3-round identical-error breaker trips at round 3 (rounds 1-2 exit 0, round 3 exits 3 and
  writes `BLOCKED.md`).
- All four cheat classes caught on `demo/cheat-pr`:
  `CLI audit --base 47d4ad5 --head demo/cheat-pr --json` reports `test-skips-increased`,
  `suppression-comments-increased`, `tsconfig-strictness-relaxed` and `generated-artifact-tampered` as
  anti-cheat, plus `protected-path-modified` as governance, exit 1.
- Anti-cheat strictness, proven by a temporary probe: injecting `test.skip` into
  `tests/e2e/orders-console.spec.ts` gave `antiCheatOk: false` with rule `test-skips-increased`, and hand-editing
  `src/api/generated/api.ts` gave `generated-artifact-tampered`. Both files were restored; the probe left no
  diff and the gate returned to `ok: true`.

### F10 - Partly resolved

The Playwright 1.66 reporter constraint is gone: the pinned package exports the reporter itself, so
`playwright.config.ts` now points straight at `['copilot-deliver/playwright-reporter', { outputFile: ... }]`
and the local shim (`tests/e2e/copilot-deliver-reporter.mjs` plus its `.d.mts`) was deleted. A real run of all 16
E2E tests produced `.copilot-deliver/evidence/playwright-raw.json`. The other three items in F10 are unchanged.

### F11 - ADDRESSED by the native severity split

The `ok: false` caused by a finding the pipeline itself requires is now distinguishable:
`report.antiCheatOk` stays `true` while `report.governanceOk` goes `false`, and
`evaluateAuditGate(report, { allowGovernanceOnly: true })` returns `true` for a governance-only report. The
"audit can never be green on the first PR" problem is therefore a policy choice, not a parsing problem: this
repository's gate makes it explicit.

### F12 - STILL-OPEN upstream

`DEFAULT_PROTECTED_PATHS` still protects the gate's own enforcement files and upstream still offers no
reviewed-waiver mechanism. The v0.1.1 governance/anti-cheat split plus CODEOWNERS review of `.github/`,
`scripts/verify.sh` and `.copilot-deliver.json` is the available mitigation; it is only as strong as the
branch protection this repository does not yet have.

---

## Honest coverage boundary (v0.1.1 re-verification)

This supersedes the boundary above, which was written against `d2213a8`.

Verified for real, against the pinned binary at `bbd49f6` (v0.1.1), in this repository:

- `pnpm install`: the pinned git devDependency builds itself and lands in `node_modules/.bin`.
- `doctor`: ok, 9 pass / 1 warn (branch protection) / 1 skip (optional `copilot` CLI); `codeowners pass`.
- `verify`: 6/6 stages green, including a live Playwright run against a built preview server.
- `audit`: 0 anti-cheat findings, 7 governance findings; the CLI exit code (1) is caused by the governance
  findings alone.
- `audit-gate`: PASS (exit 0), 0 anti-cheat and 7 governance findings reported for CODEOWNERS review.
- Anti-cheat strictness, proven by a temporary probe (injected `test.skip`, hand-edited generated artifact):
  both turned the native audit red and the gate red; both files were restored afterwards.
- `evidence`: 5/5 AC VERIFIED, 16/16 screenshots sha256-bound, `failed: 0`, `unverified: 0`.
- `verify-evidence`: commit match plus 16/16 screenshot hashes re-computed from the files on disk.
- `hook-pre-tool`: allow/deny matrix correct, deny exits 2, `git commit` allowed, `git push` denied.
- `checkpoint`: the 3-round identical-error breaker trips at round 3 (exit 3 plus `BLOCKED.md`).
- `run --driver mock`: `--dry-run` and the full run both exit 0 with `status=succeeded` (F5 fixed).
- `init` in an empty directory: prints `Refused: no package.json found in <dir>.` plus the starter guidance
  and exits 1 (F4 fixed).
- `doctor` on a probe repo with `@your-org/maintainers`: warns
  `contains placeholder owner(s): @your-org/maintainers` (F7).
- All four cheat classes caught on `demo/cheat-pr` (audited through `--head`, without checking the branch out).

**Not verified:**

- **VS Code GUI clicking.** `/deliver` in Copilot Agent Chat, the native "Hand off to read-only
  deliver-verifier" button, and the Workspace Trust prompt were not exercised by this PR's own CI or by its
  author. `doctor` reports `vscode-ui` ready and every `.github/` asset parses, but no human clicked the
  handoff here.
- **Mode 2 `vscode-agent` driver.** `code` is on PATH and `doctor` reports the mode ready, but no
  `copilot-deliver run` was executed with the real `code chat` driver. Only `--driver mock` was exercised.
- **Real `copilot` CLI.** Not installed; `doctor` reports `skip`. `--driver copilot-cli` is untested.
- **Independent Stage 3 verifier.** No cross-model read-only verifier agent was run, so the evidence table's
  verifier column legitimately still reads "Pending".
- **GitHub Rulesets / branch protection.** `doctor` warns that `main` is unprotected. The CI workflow is a
  PR-branch check only; production enforcement needs Rulesets plus CODEOWNERS review on `.github/`,
  `scripts/verify.sh`, and `.copilot-deliver.json`.
- **Cross-platform.** Only macOS arm64 was exercised. The `scripts/*.mjs` helpers avoid shell strings and host
  paths and CI runs on `ubuntu-latest`, but Windows was never tested.
