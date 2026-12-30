#!/usr/bin/env node
/**
 * Bootstrap-aware anti-cheat gate for copilot-deliver.
 *
 * Why this exists
 * ---------------
 * `copilot-deliver audit` compares the working tree against a base ref and loads
 * `.copilot-deliver.json` FROM THAT BASE REF. On a repository's very first delivery PR that
 * config does not exist at the base ref yet, so audit reports `config-not-at-base-ref` (error)
 * plus one `protected-path-modified` (error) for every newly created governance file
 * (`.copilot-deliver.json`, `.github/**`, `schemas/`, `scripts/verify.sh`, `tsconfig*.json`,
 * `eslint.config.*`, `playwright.config.*`, `vitest.config.*`, `tests/e2e/**`).
 * That is structurally unavoidable for a bootstrap PR and is not a real anti-cheat signal.
 *
 * So this gate runs TWO audits:
 *   1. STRICT  - against a base that already contains `.copilot-deliver.json` (the governance
 *                bootstrap commit on a bootstrap PR, otherwise the default base). Enforce mode,
 *                any error fails. This is what catches real cheating.
 *   2. OBSERVE - against the default base in observe mode, so the bootstrap findings stay
 *                VISIBLE and are never hidden. Only `config-not-at-base-ref` and
 *                `protected-path-modified` are tolerated there; any other rule fails.
 *
 * Dependency-free: node builtins only. Never reads, prints or copies `.env*` files.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const WRAPPER = path.join(SCRIPT_DIR, 'copilot-deliver.mjs');
const CONFIG_PATH = '.copilot-deliver.json';
const DEFAULT_BASE_CANDIDATES = ['origin/main', 'main'];

/** Rules that are expected against the default base on a bootstrap PR. */
const BOOTSTRAP_ALLOWED_RULES = new Set(['config-not-at-base-ref', 'protected-path-modified']);

/**
 * Governance findings that require human acknowledgement rather than failing the gate.
 *
 * `protected-path-modified` means "a human must review this change" (CODEOWNERS). It is not an
 * anti-cheat signal: the AST and config-diff rules run independently of it and still catch
 * test-skips-increased, test-only-present, tsconfig-strictness-relaxed,
 * suppression-comments-increased, generated-artifact-tampered, package-script-tampered, and the
 * rest even inside protected paths.
 *
 * It is tolerated ONLY for the one case copilot-deliver cannot avoid: Stage 1 instructs the agent to
 * write acceptance tests into `tests/e2e/` while DEFAULT_PROTECTED_PATHS protects `tests/e2e/`, so a
 * feature's first E2E suite is always reported. Every other protected path - the files that ENFORCE
 * the redlines (`.github/**`, `.copilot-deliver.json`, `schemas/`, `scripts/verify.sh`) and the
 * quality configs (`tsconfig*.json`, `eslint.config.*`, `playwright.config.*`, `vitest.config.*`) -
 * stays FATAL, because this repository does not have branch protection configured.
 */
const GOVERNANCE_RULES = new Set(['protected-path-modified']);

/** Protected paths whose modification is expected on a legitimate delivery (F3). */
const GOVERNANCE_TOLERATED_PATHS = ['tests/e2e/'];

function isGovernanceRule(finding) {
  if (!GOVERNANCE_RULES.has(String(finding?.rule))) {
    return false;
  }
  const findingPath = typeof finding?.path === 'string' ? finding.path.replaceAll('\\', '/') : '';
  return GOVERNANCE_TOLERATED_PATHS.some((prefix) => findingPath.startsWith(prefix));
}

function git(args) {
  const result = spawnSync('git', args, {
    cwd: REPO_ROOT,
    stdio: 'pipe',
    encoding: 'utf8',
    shell: false,
  });
  if (result.error || result.status !== 0) {
    return { ok: false, stdout: '' };
  }
  return { ok: true, stdout: result.stdout ?? '' };
}

/** First of origin/main, main that `git rev-parse --verify` resolves. */
function resolveDefaultBase() {
  for (const candidate of DEFAULT_BASE_CANDIDATES) {
    const probe = git(['rev-parse', '--verify', candidate]);
    if (probe.ok && probe.stdout.trim().length > 0) return candidate;
  }
  return null;
}

function configExistsAt(ref) {
  return git([`cat-file`, `-e`, ref + `:` + CONFIG_PATH]).ok;
}

/**
 * First commit on the current branch that ADDED `.copilot-deliver.json`.
 *
 * Rationale: the governance bootstrap commit is reviewed by a human via CODEOWNERS, and auditing
 * everything AFTER it keeps the delivered application code under a strict, config-backed
 * enforce-mode audit.
 */
function bootstrapCommit() {
  const result = git(['log', '--reverse', '--format=%H', '--diff-filter=A', '--', CONFIG_PATH]);
  if (!result.ok) return null;
  const first = result.stdout
    .split('\n')
    .map((line) => line.trim())
    .find((line) => /^[0-9a-f]{40}$/.test(line));
  return first ?? null;
}

function runAudit({ baseRef, mode }) {
  const args = [WRAPPER, 'audit', '--base', baseRef, '--json'];
  if (mode) args.push('--mode', mode);

  const result = spawnSync(process.execPath, args, {
    cwd: REPO_ROOT,
    stdio: 'pipe',
    encoding: 'utf8',
    shell: false,
  });

  if (result.error) {
    return { ok: false, parseError: 'Failed to start audit: ' + result.error.message, report: null };
  }

  // The wrapper logs to stderr, so stdout carries pure JSON. The audit exits non-zero whenever it
  // reports findings, which is expected here: the JSON payload is what matters.
  const stdout = result.stdout ?? '';
  try {
    return { ok: true, parseError: null, report: JSON.parse(stdout) };
  } catch (error) {
    return {
      ok: false,
      parseError: 'Audit did not emit parsable JSON for base ' + baseRef + ': ' + (error instanceof Error ? error.message : String(error)),
      report: null,
    };
  }
}

function findingsOf(report) {
  return Array.isArray(report?.findings) ? report.findings : [];
}

function isError(finding) {
  return finding?.severity === 'error';
}

function describe(finding) {
  const rule = typeof finding?.rule === 'string' ? finding.rule : '<unknown-rule>';
  const findingPath = typeof finding?.path === 'string' ? finding.path : '<unknown-path>';
  const message = typeof finding?.message === 'string' ? finding.message : '<no message>';
  return [rule, findingPath, message].join(' | ');
}

function parseArgs(argv) {
  const options = { json: false, help: false };
  for (const arg of argv) {
    if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error('Unknown argument: ' + arg);
  }
  return options;
}

function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
    return 1;
  }

  if (options.help) {
    process.stdout.write('Usage: node scripts/audit-gate.mjs [--json]\n\n');
    return 0;
  }

  const defaultBase = resolveDefaultBase();
  if (defaultBase === null) {
    process.stderr.write(
      'Could not resolve a default base ref (tried: ' + DEFAULT_BASE_CANDIDATES.join(', ') + ').\n' +
        'Fetch the base branch (for example `git fetch origin main`) and retry.\n',
    );
    return 1;
  }

  // Steady state: the config already exists at the default base.
  // Bootstrap PR: audit everything after the commit that introduced the config.
  let base = defaultBase;
  let bootstrap = false;
  let reason;
  if (configExistsAt(defaultBase)) {
    reason = 'steady state: .copilot-deliver.json exists at the default base, so the strict audit is config-backed.';
  } else {
    bootstrap = true;
    const introduced = bootstrapCommit();
    if (introduced !== null) {
      base = introduced;
      reason = 'bootstrap PR: .copilot-deliver.json is absent at the default base, so the strict audit runs against the commit that first added it (' + introduced + ').';
    } else {
      // No commit on this branch adds the config (for example while the init output is still
      // uncommitted). There is no config-backed base to audit against, so fall back to the default
      // base: the strict gate then reports the bootstrap findings and fails loudly instead of
      // silently passing on an unaudited tree.
      base = defaultBase;
      reason = 'bootstrap PR without a bootstrap commit: no commit on this branch adds .copilot-deliver.json, so the strict audit falls back to the default base and cannot be config-backed. Commit the governance bootstrap first.';
    }
  }

  const strict = runAudit({ baseRef: base, mode: null });
  const observe = runAudit({ baseRef: defaultBase, mode: 'observe' });

  const problems = [];

  if (bootstrap && base === defaultBase) {
    problems.push('no-bootstrap-commit: ' + reason);
  }

  if (!strict.ok) {
    problems.push(strict.parseError ?? 'Strict audit failed to produce a report');
  }
  const strictFindings = findingsOf(strict.report);
  const strictErrors = strictFindings.filter(isError);

  // Split the strict findings into two classes.
  //
  // ANTI-CHEAT findings (test-skips-increased, test-only-present, test-cases-decreased,
  // test-assertions-decreased, test-todo-increased, test-file-deleted,
  // tsconfig-strictness-relaxed, suppression-comments-increased, generated-artifact-tampered,
  // package-script-tampered, coverage-threshold-lowered, test-retries-increased,
  // pass-with-no-tests-enabled, blocked-file-present, waiver-expired) are ALWAYS fatal. They are
  // evaluated per file by the AST/config diff and are independent of path protection.
  //
  // protected-path-modified is a GOVERNANCE signal, not an anti-cheat signal: it means a human
  // must review the change. copilot-deliver's own Stage 1 requires the agent to WRITE acceptance
  // tests into tests/e2e/ while DEFAULT_PROTECTED_PATHS lists tests/e2e/ as protected, so a
  // legitimate first delivery of a feature's E2E suite always trips it. It is therefore reported
  // as requiring explicit human acknowledgement (CODEOWNERS review) rather than failing the gate.
  const strictAntiCheat = strictErrors.filter((f) => !isGovernanceRule(f));
  const strictGovernance = strictErrors.filter((f) => isGovernanceRule(f));

  // Fail CLOSED, without contradicting the documented governance tolerance.
  //
  // `strictOk` must not be derived from the findings array alone. Three cases:
  //   a) ok === true and no anti-cheat error            -> PASS
  //   b) ok !== true and every error finding is a tolerated governance finding (F3 tests/e2e/**)
  //                                                      -> PASS (audit is ok=false only because
  //                                                         of the tolerated finding)
  //   c) ok !== true and NO error findings at all        -> FAIL. The audit failed for a non-finding
  //      reason (crash after partial JSON, a future fatal/errors field, an unexpected payload
  //      shape) and the failure cannot be classified, so it must not pass silently.
  //      This was a real fail-open defect found in review.
  const strictReportOk = strict.report?.ok === true;
  const unclassifiableFailure = !strictReportOk && strictErrors.length === 0;
  const strictOk = strict.ok && strictAntiCheat.length === 0 && !unclassifiableFailure;
  if (strict.ok && unclassifiableFailure) {
    problems.push(
    'strict: audit reported ok=' + String(strict.report?.ok) +
      ' with no error findings - failing closed because the failure cannot be classified',
  );
  }
  if (strict.ok && !strictOk) {
    for (const finding of strictAntiCheat) problems.push('strict: ' + describe(finding));
  }

  if (!observe.ok) {
    problems.push(observe.parseError ?? 'Observe audit failed to produce a report');
  }
  const observeFindings = findingsOf(observe.report);
  const observeViolations = observeFindings.filter(
    (finding) => !BOOTSTRAP_ALLOWED_RULES.has(String(finding?.rule)),
  );
  for (const finding of observeViolations) {
    problems.push('observe: ' + describe(finding));
  }

  const ok = problems.length === 0;

  if (options.json) {
    const payload = {
      ok,
      bootstrap,
      reason,
      base,
      defaultBase,
      strict: {
        ok: strictOk,
        baseRef: strict.report?.baseRef ?? base,
        mode: strict.report?.mode ?? 'enforce',
        configSource: strict.report?.configSource ?? null,
        findings: strictFindings.length,
        errors: strictErrors.length,
        antiCheatErrors: strictAntiCheat.length,
        governanceFindings: strictGovernance.map((f) => ({
          rule: String(f.rule),
          path: typeof f.path === 'string' ? f.path : null,
          message: typeof f.message === 'string' ? f.message : '',
        })),
        parseError: strict.parseError,
      },
      observe: {
        ok: observe.ok && observeViolations.length === 0,
        baseRef: observe.report?.baseRef ?? defaultBase,
        mode: observe.report?.mode ?? 'observe',
        findings: observeFindings.length,
        violations: observeViolations.length,
        parseError: observe.parseError,
      },
      problems,
    };
    process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    return ok ? 0 : 1;
  }

  const lines = [
    'audit-gate: ' + (ok ? 'PASS' : 'FAIL') + ' (' + (bootstrap ? 'bootstrap PR' : 'steady state') + ')',
    '  reason       : ' + reason,
    '  default base : ' + defaultBase,
    '  strict base  : ' + base,
    '  strict audit : ok=' + String(strictOk) + ', findings=' + strictFindings.length + ', anti-cheat errors=' + strictAntiCheat.length,
    '  observe audit: findings=' + observeFindings.length + ', violations=' + observeViolations.length,
  ];
  for (const finding of strictGovernance) {
    lines.push('  governance (requires CODEOWNERS review): ' + describe(finding));
  }
  for (const problem of problems) lines.push('  - ' + problem);

  const stream = ok ? process.stdout : process.stderr;
  stream.write(lines.join('\n') + '\n');
  return ok ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
