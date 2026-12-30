#!/usr/bin/env node
/**
 * Independently re-verify a copilot-deliver evidence manifest.
 *
 * Reads `.copilot-deliver/evidence/evidence.json` and checks:
 *  - commitSha matches `git rev-parse HEAD` (unless --allow-commit-mismatch)
 *  - every screenshot entry: file exists, lives inside the repo root, sha256 of its
 *    bytes equals the manifest value
 *  - summary.failed === 0 && summary.unverified === 0 (unless --allow-unverified)
 *
 * Exits 0 when everything checks out, 1 otherwise. No dependencies.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const EVIDENCE_REL = path.join('.copilot-deliver', 'evidence', 'evidence.json');

function parseArgs(argv) {
  const options = {
    json: false,
    allowCommitMismatch: false,
    allowUnverified: false,
    evidence: path.join(REPO_ROOT, EVIDENCE_REL),
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--allow-commit-mismatch') options.allowCommitMismatch = true;
    else if (arg === '--allow-unverified') options.allowUnverified = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--evidence') {
      const next = argv[i + 1];
      if (next === undefined) throw new Error('--evidence requires a path');
      options.evidence = path.resolve(REPO_ROOT, next);
      i += 1;
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function currentCommit() {
  const res = spawnSync('git', ['rev-parse', 'HEAD'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    shell: false,
  });
  if (res.error || res.status !== 0) return null;
  const head = (res.stdout ?? '').trim();
  return /^[0-9a-f]{40}$/.test(head) ? head : null;
}

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

/** True when `candidate` resolves inside the repo root (no traversal escape). */
function isInsideRepo(candidate) {
  const resolved = path.resolve(candidate);
  const rel = path.relative(REPO_ROOT, resolved);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function collectScreenshots(manifest) {
  const entries = [];
  const seen = new Set();
  const push = (entry, where) => {
    if (!isRecord(entry)) return;
    const file = entry.file ?? entry.path ?? entry.screenshot ?? entry.filePath;
    if (typeof file !== 'string' || file.length === 0) return;
    const sha256 = entry.sha256 ?? entry.hash ?? entry.sha256sum;
    entries.push({ file, sha256: typeof sha256 === 'string' ? sha256 : null, where });
    seen.add(file);
  };

  if (Array.isArray(manifest.screenshots)) {
    for (const entry of manifest.screenshots) push(entry, 'screenshots');
  }

  const walk = (node, trail) => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, `${trail}[${index}]`));
      return;
    }
    if (!isRecord(node)) return;
    if (Array.isArray(node.screenshots)) {
      node.screenshots.forEach((item) => push(item, trail));
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'screenshots') continue;
      if (Array.isArray(value) || isRecord(value)) walk(value, `${trail}.${key}`);
    }
  };
  walk(manifest, 'root');

  return entries;
}

export function verifyEvidence(options) {
  const problems = [];
  const warnings = [];
  const checks = [];

  if (!fs.existsSync(options.evidence)) {
    return {
      ok: false,
      evidencePath: options.evidence,
      problems: [`Evidence manifest not found: ${path.relative(REPO_ROOT, options.evidence)}`],
      warnings,
      checks,
    };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(options.evidence, 'utf8'));
  } catch (error) {
    return {
      ok: false,
      evidencePath: options.evidence,
      problems: [`Evidence manifest is not valid JSON: ${error instanceof Error ? error.message : String(error)}`],
      warnings,
      checks,
    };
  }

  if (!isRecord(manifest)) {
    return {
      ok: false,
      evidencePath: options.evidence,
      problems: ['Evidence manifest must be a JSON object'],
      warnings,
      checks,
    };
  }

  // 1. commit
  const head = currentCommit();
  const manifestCommit = typeof manifest.commitSha === 'string' ? manifest.commitSha : null;
  if (manifestCommit === null) {
    problems.push('Manifest is missing a string `commitSha`');
    checks.push({ name: 'commit', ok: false, detail: 'commitSha missing' });
  } else if (head === null) {
    problems.push('Could not resolve `git rev-parse HEAD`');
    checks.push({ name: 'commit', ok: false, detail: 'git rev-parse HEAD failed' });
  } else if (head !== manifestCommit) {
    const message = `commitSha mismatch: manifest ${manifestCommit}, HEAD ${head}`;
    if (options.allowCommitMismatch) {
      checks.push({ name: 'commit', ok: true, detail: `${message} (allowed)` });
    } else {
      problems.push(message);
      checks.push({ name: 'commit', ok: false, detail: message });
    }
  } else {
    checks.push({ name: 'commit', ok: true, detail: head });
  }

  // 2. screenshots
  const screenshots = collectScreenshots(manifest);
  const screenshotResults = [];
  if (screenshots.length === 0) {
    checks.push({ name: 'screenshots', ok: true, detail: '0 entries (nothing to verify)' });
    warnings.push('Evidence manifest contains no screenshot entries');
  }
  for (const entry of screenshots) {
    const abs = path.resolve(REPO_ROOT, entry.file);
    const item = { file: entry.file, where: entry.where, ok: false, detail: '' };
    if (!isInsideRepo(abs)) {
      item.detail = 'path resolves outside the repo root';
      problems.push(`Screenshot outside repo root: ${entry.file}`);
    } else if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      item.detail = 'file does not exist';
      problems.push(`Screenshot missing: ${entry.file}`);
    } else if (entry.sha256 === null) {
      item.detail = 'manifest entry has no sha256';
      problems.push(`Screenshot entry has no sha256: ${entry.file}`);
    } else {
      const actual = sha256File(abs);
      if (actual !== entry.sha256) {
        item.detail = `sha256 mismatch (manifest ${entry.sha256}, actual ${actual})`;
        problems.push(`Screenshot hash mismatch: ${entry.file}`);
      } else {
        item.ok = true;
        item.detail = actual;
      }
    }
    screenshotResults.push(item);
  }
  if (screenshots.length > 0) {
    checks.push({
      name: 'screenshots',
      ok: screenshotResults.every((item) => item.ok),
      detail: `${screenshotResults.filter((item) => item.ok).length}/${screenshotResults.length} verified`,
    });
  }

  // 3. summary
  const summary = isRecord(manifest.summary) ? manifest.summary : null;
  if (summary === null) {
    problems.push('Manifest is missing a `summary` object');
    checks.push({ name: 'summary', ok: false, detail: 'summary missing' });
  } else {
    const failed = Number(summary.failed ?? 0);
    const unverified = Number(summary.unverified ?? 0);
    if (failed === 0 && unverified === 0) {
      checks.push({ name: 'summary', ok: true, detail: 'failed=0, unverified=0' });
    } else {
      const message = `summary reports failed=${failed}, unverified=${unverified}`;
      if (options.allowUnverified) {
        checks.push({ name: 'summary', ok: true, detail: `${message} (allowed)` });
      } else {
        problems.push(message);
        checks.push({ name: 'summary', ok: false, detail: message });
      }
    }
  }

  return {
    ok: problems.length === 0,
    evidencePath: options.evidence,
    commitSha: manifestCommit,
    headSha: head,
    screenshots: screenshotResults,
    checks,
    warnings,
    problems,
  };
}

function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }

  if (options.help) {
    process.stdout.write(
      [
        'Usage: node scripts/verify-evidence.mjs [--json] [--allow-commit-mismatch] [--allow-unverified] [--evidence <path>]',
        '',
      ].join('\n'),
    );
    return 0;
  }

  const report = verifyEvidence(options);

  if (options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else if (report.ok) {
    process.stdout.write(
      [
        `Evidence verified: ${path.relative(REPO_ROOT, report.evidencePath)}`,
        ...report.checks.map((check) => `  [${check.ok ? 'ok' : 'FAIL'}] ${check.name}: ${check.detail}`),
        ...report.warnings.map((warning) => `  [warn] ${warning}`),
        '',
      ].join('\n'),
    );
  } else {
    process.stderr.write(
      [
        `Evidence verification FAILED: ${path.relative(REPO_ROOT, report.evidencePath)}`,
        ...report.problems.map((problem) => `  - ${problem}`),
        '',
      ].join('\n'),
    );
  }

  return report.ok ? 0 : 1;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (invokedDirectly) {
  process.exitCode = main(process.argv.slice(2));
}

export { REPO_ROOT };
