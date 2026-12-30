# Dogfood Findings — copilot-deliver @ d2213a8

Findings from building this repository from an empty directory with the real
`copilot-deliver` CLI pinned at commit `d2213a846be6f88af939575e8f98ae560bd0e294` (`d2213a8`).
Every finding below was reproduced against the real binary; nothing is inferred from reading source alone.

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