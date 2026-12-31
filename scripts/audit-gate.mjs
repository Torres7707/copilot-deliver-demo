#!/usr/bin/env node
/**
 * The ONE official audit entry point of this repository.
 *
 * It runs the NATIVE copilot-deliver v0.1.1+ audit and then applies upstream's OWN severity split
 * through the helper upstream exports (`evaluateAuditGate`), so this repository never re-implements
 * the anti-cheat / governance classification:
 *
 *   node_modules/.bin/copilot-deliver audit --base <base> --bootstrap --json
 *
 * Upstream v0.1.1+ ships:
 *   - report.antiCheatOk      false as soon as an anti-cheat finding exists
 *   - report.governanceOk     false as soon as a governance finding exists
 *   - report.findingsByClass  { antiCheat: [...], governance: [...] }
 *   - evaluateAuditGate(report, { allowGovernanceOnly: true })
 *
 * Policy of this repository (exactly the policy CI applies):
 *   FAIL  anti-cheat findings exist, OR the native audit could not be executed or parsed, OR the
 *         payload does not carry the expected v0.1.1+ shape (fail closed, never fail open)
 *   PASS  governance findings only. They are printed for CODEOWNERS review but they never block
 *         the delivery: `protected-path-modified` on `.github/` or `tests/e2e/` is exactly what a
 *         legitimate first delivery looks like, and the pipeline itself demands those files.
 *
 * Dependency-free apart from the pinned copilot-deliver package itself, cross-platform (every child
 * process is spawned with an argument array, never a shell string), and it never reads, prints or
 * copies `.env*` files.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const PKG_DIR = path.join(REPO_ROOT, 'node_modules', 'copilot-deliver');
const BIN_REL = path.join('dist', 'bin', 'copilot-deliver.js');
const AUDIT_MODULE_REL = path.join('dist', 'audit', 'index.js');
const SHIM_CANDIDATES = [
  path.join(REPO_ROOT, 'node_modules', '.bin', 'copilot-deliver'),
  path.join(REPO_ROOT, 'node_modules', '.bin', 'copilot-deliver.cmd'),
];

/** Resolve the native CLI: the package bin entry first, then the pnpm shim. */
export function resolveCli() {
  const binPath = path.join(PKG_DIR, BIN_REL);
  if (fs.existsSync(binPath)) {
    return {
      command: process.execPath,
      args: [binPath],
      source: path.relative(REPO_ROOT, binPath),
    };
  }
  for (const shim of SHIM_CANDIDATES) {
    if (fs.existsSync(shim)) {
      return { command: shim, args: [], source: path.relative(REPO_ROOT, shim) };
    }
  }
  return null;
}

/**
 * Load upstream's own gate helpers. A missing package is a hard failure: the gate must never
 * silently degrade into a self-made classification that could pass an anti-cheat violation.
 */
async function loadUpstreamGate() {
  const attempts = [
    () => import('copilot-deliver'),
    () => import(pathToFileURL(path.join(PKG_DIR, AUDIT_MODULE_REL)).href),
  ];
  for (const attempt of attempts) {
    try {
      const upstream = await attempt();
      if (typeof upstream.evaluateAuditGate !== 'function') continue;
      return {
        evaluateAuditGate: upstream.evaluateAuditGate,
        classifyAuditFindings:
          typeof upstream.classifyAuditFindings === 'function' ? upstream.classifyAuditFindings : null,
      };
    } catch {
      // try the next resolution strategy
    }
  }
  return null;
}
function describeFinding(finding) {
  const rule = typeof finding?.rule === 'string' ? finding.rule : '<unknown-rule>';
  const severity = typeof finding?.severity === 'string' ? finding.severity : 'error';
  const findingPath = typeof finding?.path === 'string' ? finding.path : '<no path>';
  const waived = finding?.waived === true ? ' [waived]' : '';
  return severity.toUpperCase() + ' ' + rule + ' | ' + findingPath + waived;
}

/** Split findings the way upstream does, preferring the native report's own split. */
function splitByClass(report, upstream) {
  const native = report?.findingsByClass;
  if (native && Array.isArray(native.antiCheat) && Array.isArray(native.governance)) {
    return { antiCheat: native.antiCheat, governance: native.governance };
  }
  const findings = Array.isArray(report?.findings) ? report.findings : [];
  if (typeof upstream?.classifyAuditFindings === 'function') {
    return upstream.classifyAuditFindings(findings);
  }
  return { antiCheat: findings, governance: [] };
}

function parseArgs(argv) {
  const options = { json: false, help: false, base: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      options.json = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--base') {
      const next = argv[i + 1];
      if (next === undefined) throw new Error('--base requires a git ref');
      options.base = next;
      i += 1;
    } else {
      throw new Error('Unknown argument: ' + arg);
    }
  }
  return options;
}

function fail(lines) {
  process.stderr.write(['audit-gate: FAIL (fail closed)', ...lines, ''].join('\n'));
  return 1;
}

async function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
    return 1;
  }

  if (options.help) {
    process.stdout.write(
      [
        'Usage: node scripts/audit-gate.mjs [--json] [--base <git-ref>]',
        '',
        'Runs the native copilot-deliver audit (--bootstrap, so a repository whose config is not',
        'at the base ref still gets a meaningful report) and applies upstream v0.1.1+ semantics:',
        'anti-cheat findings are fatal, governance findings are reported for CODEOWNERS review and',
        'do not block the delivery.',
        '',
      ].join('\n'),
    );
    return 0;
  }

  const cli = resolveCli();
  if (cli === null) {
    return fail([
      '  The native copilot-deliver CLI is not installed.',
      '  Expected node_modules/copilot-deliver (pinned git dependency) - run: pnpm install',
    ]);
  }

  const upstream = await loadUpstreamGate();
  if (upstream === null) {
    return fail([
      '  Could not load the upstream audit helpers (copilot-deliver is not importable).',
      '  Run: pnpm install',
    ]);
  }
  const auditArgs = ['audit', '--bootstrap', '--json'];
  if (options.base !== null) auditArgs.push('--base', options.base);

  const audit = spawnSync(cli.command, [...cli.args, ...auditArgs], {
    cwd: REPO_ROOT,
    stdio: 'pipe',
    encoding: 'utf8',
    shell: false,
  });

  if (audit.error) {
    return fail(['  Failed to start the native audit: ' + audit.error.message]);
  }

  const stdout = audit.stdout ?? '';
  let report;
  try {
    report = JSON.parse(stdout);
  } catch (error) {
    const stderr = String(audit.stderr ?? '').trim();
    return fail([
      '  The native audit did not emit parsable JSON: ' +
        (error instanceof Error ? error.message : String(error)),
      '  stderr: ' + (stderr.length > 0 ? stderr : '<empty>'),
    ]);
  }
  const shapeOk =
    report !== null &&
    typeof report === 'object' &&
    typeof report.ok === 'boolean' &&
    typeof report.antiCheatOk === 'boolean' &&
    typeof report.governanceOk === 'boolean' &&
    Array.isArray(report.findings);

  if (!shapeOk) {
    return fail([
      '  The native audit JSON does not carry the expected v0.1.1+ shape',
      '  (ok / antiCheatOk / governanceOk / findings).',
    ]);
  }

  const classes = splitByClass(report, upstream);
  const antiCheatFindings = classes.antiCheat;
  const governanceFindings = classes.governance;

  // Upstream decides the outcome. Governance-only findings are allowed through; anti-cheat
  // findings, and anything upstream cannot classify, fail closed.
  const gateOk = upstream.evaluateAuditGate(report, { allowGovernanceOnly: true });

  const fatal = [];
  for (const finding of antiCheatFindings) {
    fatal.push('anti-cheat: ' + describeFinding(finding));
  }
  if (!gateOk && fatal.length === 0) {
    fatal.push(
      'the native audit gate rejected the report (anti-cheat findings present or unclassifiable)',
    );
  }

  const reported = [];
  for (const finding of governanceFindings) {
    reported.push('governance (CODEOWNERS review): ' + describeFinding(finding));
  }

  const ok = gateOk && fatal.length === 0;

  if (options.json) {
    const payload = {
      ok,
      base: typeof report.baseRef === 'string' ? report.baseRef : null,
      antiCheatOk: report.antiCheatOk,
      governanceOk: report.governanceOk,
      nativeOk: report.ok,
      bootstrap: report.bootstrap === true,
      policy: 'anti-cheat fatal; governance reported for CODEOWNERS review and non-blocking',
      counts: {
        antiCheat: antiCheatFindings.length,
        governance: governanceFindings.length,
        fatal: fatal.length,
        reported: reported.length,
      },
      fatal,
      reported,
    };
    process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
    return ok ? 0 : 1;
  }

  const lines = [
    'audit-gate: ' + (ok ? 'PASS' : 'FAIL'),
    '  base         : ' + (typeof report.baseRef === 'string' ? report.baseRef : '<unknown>'),
    '  native audit : ok=' +
      String(report.ok) +
      ', antiCheatOk=' +
      String(report.antiCheatOk) +
      ', governanceOk=' +
      String(report.governanceOk),
    '  findings     : ' +
      antiCheatFindings.length +
      ' anti-cheat, ' +
      governanceFindings.length +
      ' governance',
  ];
  for (const line of reported) lines.push('  - [' + line + ']');
  for (const line of fatal) lines.push('  - [' + line + ']');
  const stream = ok ? process.stdout : process.stderr;
  stream.write(lines.join('\n') + '\n');
  return ok ? 0 : 1;
}

process.exitCode = await main(process.argv.slice(2));
