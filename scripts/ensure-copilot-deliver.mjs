#!/usr/bin/env node
/**
 * Materialise the real `copilot-deliver` CLI from a pinned GitHub commit into a
 * gitignored `.tools/copilot-deliver` directory.
 *
 * Cross-platform (macOS / Linux / Windows) and CI-safe:
 *  - no shell strings: every child process is spawned with an argument array
 *  - no absolute host paths, no reference to a sibling checkout
 *  - writes only inside `<repoRoot>/.tools`
 *  - never reads, prints or copies `.env*` files
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_URL = 'https://github.com/Torres7707/copilot-deliver.git';
export const PINNED_COMMIT = 'd2213a846be6f88af939575e8f98ae560bd0e294';
export const PINNED_COMMIT_SHORT = PINNED_COMMIT.slice(0, 7);

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const TOOLS_DIR = path.join(REPO_ROOT, '.tools');
const TARGET_DIR = path.join(TOOLS_DIR, 'copilot-deliver');
const BIN_REL = path.join('dist', 'bin', 'copilot-deliver.js');
const REPORTER_REL = path.join('dist', 'evidence', 'playwright-reporter.js');

const IS_WINDOWS = process.platform === 'win32';

class StepError extends Error {
  constructor(message, { command, args, result } = {}) {
    super(message);
    this.name = 'StepError';
    this.command = command;
    this.args = args;
    this.result = result;
  }
}

function describe(command, args) {
  return [command, ...args].join(' ');
}

/** Spawn a command with an argument array (never a shell string). Throws on failure. */
function run(command, args, { cwd = REPO_ROOT, stdio = 'pipe', allowFailure = false } = {}) {
  const result = spawnSync(command, args, { cwd, stdio, encoding: 'utf8', shell: false });
  if (result.error) {
    if (allowFailure) return { ok: false, result, error: result.error };
    throw new StepError(`Failed to start: ${describe(command, args)} (${result.error.message})`, {
      command,
      args,
      result,
    });
  }
  if (result.status !== 0) {
    if (allowFailure) return { ok: false, result };
    const stderr = typeof result.stderr === 'string' ? result.stderr.trim() : '';
    const stdout = typeof result.stdout === 'string' ? result.stdout.trim() : '';
    const detail = [stderr, stdout].filter(Boolean).join('\n');
    throw new StepError(
      `Command failed (exit ${result.status}): ${describe(command, args)}${detail ? `\n${detail}` : ''}`,
      { command, args, result },
    );
  }
  return { ok: true, result, stdout: typeof result.stdout === 'string' ? result.stdout : '' };
}

function git(args, options) {
  return run('git', args, options);
}

function readHead(cwd) {
  const res = run('git', ['-C', cwd, 'rev-parse', 'HEAD'], { allowFailure: true });
  if (!res.ok) return null;
  const head = res.stdout.trim();
  return /^[0-9a-f]{40}$/.test(head) ? head : null;
}

/**
 * Resolve how to invoke pnpm without a shell string.
 * Returns `{ command, prefixArgs }`.
 */
function resolvePnpm() {
  const execpath = process.env.npm_execpath;
  if (execpath && /\.(c|m)?js$/.test(execpath) && fs.existsSync(execpath)) {
    return { command: process.execPath, prefixArgs: [execpath] };
  }
  const candidates = IS_WINDOWS ? ['pnpm.exe', 'pnpm.cmd', 'pnpm'] : ['pnpm'];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ['--version'], {
      cwd: REPO_ROOT,
      stdio: 'pipe',
      encoding: 'utf8',
      shell: false,
    });
    if (!probe.error && probe.status === 0) {
      return { command: candidate, prefixArgs: [] };
    }
  }
  throw new StepError(
    'Could not find a runnable pnpm. Install pnpm (https://pnpm.io/installation) and make sure it is on PATH.',
  );
}

function runPnpm(args, { cwd, pnpm = resolvePnpm() } = {}) {
  return run(pnpm.command, [...pnpm.prefixArgs, ...args], { cwd, stdio: 'inherit' });
}

/**
 * Ensure the pinned copilot-deliver checkout exists and is built.
 * @param {{ force?: boolean, log?: (msg: string) => void }} [options]
 */
export function ensureCopilotDeliver({ force = false, log = () => {} } = {}) {
  const binPath = path.join(TARGET_DIR, BIN_REL);
  const reporterPath = path.join(TARGET_DIR, REPORTER_REL);

  fs.mkdirSync(TOOLS_DIR, { recursive: true });

  const gitDir = path.join(TARGET_DIR, '.git');
  if (!fs.existsSync(gitDir)) {
    log(`Cloning ${REPO_URL} into ${path.relative(REPO_ROOT, TARGET_DIR)} ...`);
    git(['clone', REPO_URL, TARGET_DIR], { stdio: 'inherit' });
  } else {
    log(`Reusing existing checkout at ${path.relative(REPO_ROOT, TARGET_DIR)}`);
  }

  const headBefore = readHead(TARGET_DIR);
  const alreadyBuilt = fs.existsSync(binPath) && fs.existsSync(reporterPath);

  if (alreadyBuilt && headBefore === PINNED_COMMIT && !force) {
    log(`copilot-deliver already at pinned commit ${PINNED_COMMIT_SHORT}; nothing to do.`);
    return { ok: true, commit: headBefore, binPath, reporterPath, built: false };
  }

  log(`Fetching pinned commit ${PINNED_COMMIT_SHORT} ...`);
  const shallow = git(['-C', TARGET_DIR, 'fetch', '--depth', '1', 'origin', PINNED_COMMIT], {
    allowFailure: true,
  });
  if (!shallow.ok) {
    log('Shallow fetch of the raw SHA was refused; falling back to a full fetch.');
    git(['-C', TARGET_DIR, 'fetch', 'origin'], { stdio: 'inherit' });
  }

  git(['-C', TARGET_DIR, 'checkout', '--detach', PINNED_COMMIT], { stdio: 'inherit' });

  const head = readHead(TARGET_DIR);
  if (head !== PINNED_COMMIT) {
    throw new StepError(
      `Pinned commit verification failed: expected ${PINNED_COMMIT}, got ${head ?? '<unknown>'}.\n` +
        `Re-run with --force after removing ${path.relative(REPO_ROOT, TARGET_DIR)} if the checkout is corrupt.`,
    );
  }

  log('Installing copilot-deliver dependencies ...');
  const pnpm = resolvePnpm();
  runPnpm(['install', '--frozen-lockfile'], { cwd: TARGET_DIR, pnpm });

  log('Building copilot-deliver ...');
  runPnpm(['build'], { cwd: TARGET_DIR, pnpm });

  const missing = [binPath, reporterPath].filter((p) => !fs.existsSync(p));
  if (missing.length > 0) {
    throw new StepError(
      `Build finished but expected artefacts are missing:\n${missing
        .map((p) => `  - ${path.relative(REPO_ROOT, p)}`)
        .join('\n')}`,
    );
  }

  return { ok: true, commit: head, binPath, reporterPath, built: true };
}

function parseArgs(argv) {
  const options = { force: false, json: false, help: false };
  for (const arg of argv) {
    if (arg === '--force') options.force = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 1;
  }

  if (options.help) {
    process.stdout.write(
      [
        'Usage: node scripts/ensure-copilot-deliver.mjs [--force] [--json]',
        '',
        `  --force  Re-clone state and rebuild even when the pinned commit is already built`,
        `  --json   Print a machine-readable result`,
        '',
      ].join('\n'),
    );
    return 0;
  }

  const log = options.json ? () => {} : (msg) => process.stdout.write(`${msg}\n`);

  try {
    const result = ensureCopilotDeliver({ force: options.force, log });
    if (options.json) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      process.stdout.write(
        [
          `copilot-deliver ready at commit ${result.commit} (${result.built ? 'built' : 'cached'})`,
          `  bin:      ${result.binPath}`,
          `  reporter: ${result.reporterPath}`,
          '',
        ].join('\n'),
      );
    }
    return 0;
  } catch (error) {
    if (options.json) {
      process.stdout.write(
        `${JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }, null, 2)}\n`,
      );
    } else {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    }
    return 1;
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (invokedDirectly) {
  process.exitCode = main(process.argv.slice(2));
}

export { BIN_REL, REPORTER_REL, TARGET_DIR, REPO_ROOT };
