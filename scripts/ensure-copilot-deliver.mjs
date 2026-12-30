#!/usr/bin/env node
/**
 * Verify the pinned `copilot-deliver` CLI that this repository consumes.
 *
 * Upstream v0.1.1 ships a `prepare` script (`tsc -p tsconfig.build.json`), so the pinned git
 * dependency builds ITSELF during `pnpm install`. There is therefore nothing to clone and nothing
 * to build by hand, and this script never touches the network.
 *
 * The CLI is consumed as a pinned git devDependency:
 *
 *   "copilot-deliver": "github:Torres7707/copilot-deliver#bbd49f65a6d48ff1cc78e80f1a28c66ff096983a"
 *
 * plus a `pnpm-workspace.yaml` `allowBuilds` entry for the resolved tarball URL, which is what
 * allows pnpm to run that prepare script for the pinned dependency.
 *
 * What this script does:
 *   - resolves the local CLI (`node_modules/.bin/copilot-deliver` and the package bin entry)
 *   - runs `--version` and requires the pinned version (0.1.1)
 *   - fails loudly when the CLI is missing or reports a different version
 *
 * `--force` re-runs `pnpm install` for the pinned dependency (the only step that can rebuild it).
 *
 * Dependency-free (node builtins only), cross-platform (every child process is spawned with an
 * argument array, never a shell string), and it never reads, prints or copies `.env*` files.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Upstream repository the CLI is consumed from. */
export const REPO_URL = 'https://github.com/Torres7707/copilot-deliver.git';

/** The pinned upstream commit (copilot-deliver v0.1.1). */
export const PINNED_COMMIT = 'bbd49f65a6d48ff1cc78e80f1a28c66ff096983a';
export const PINNED_COMMIT_SHORT = PINNED_COMMIT.slice(0, 7);

/** The upstream version this repository pins. */
export const EXPECTED_VERSION = '0.1.1';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const PKG_DIR = path.join(REPO_ROOT, 'node_modules', 'copilot-deliver');
const BIN_REL = path.join('dist', 'bin', 'copilot-deliver.js');
const SHIM_CANDIDATES = [
  path.join(REPO_ROOT, 'node_modules', '.bin', 'copilot-deliver'),
  path.join(REPO_ROOT, 'node_modules', '.bin', 'copilot-deliver.cmd'),
];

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

/** Spawn a command with an argument array (never a shell string). */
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

/**
 * Resolve how to invoke pnpm without a shell string.
 * Returns `{ command, prefixArgs }`.
 */
function resolvePnpm() {
  const execpath = process.env.npm_execpath;
  if (execpath && /\.(c|m)?js$/.test(execpath) && fs.existsSync(execpath)) {
    return { command: process.execPath, prefixArgs: [execpath] };
  }
  const candidates =
    process.platform === 'win32' ? ['pnpm.exe', 'pnpm.cmd', 'pnpm'] : ['pnpm'];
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

/**
 * Resolve the local pinned CLI.
 *
 * The package bin entry (`dist/bin/copilot-deliver.js`) is preferred because it can be executed
 * with the current Node binary on every platform; the `node_modules/.bin` shim is the fallback.
 */
export function resolveCli() {
  const binPath = path.join(PKG_DIR, BIN_REL);
  if (fs.existsSync(binPath)) {
    return {
      command: process.execPath,
      args: [binPath],
      source: path.relative(REPO_ROOT, binPath),
      binPath,
    };
  }
  for (const shim of SHIM_CANDIDATES) {
    if (fs.existsSync(shim)) {
      return { command: shim, args: [], source: path.relative(REPO_ROOT, shim), binPath: null };
    }
  }
  return null;
}

/** Version declared by the installed package (null when the package is not installed). */
export function installedPackageVersion() {
  try {
    const raw = fs.readFileSync(path.join(PKG_DIR, 'package.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed.version === 'string' ? parsed.version : null;
  } catch {
    return null;
  }
}

/**
 * Verify that the pinned CLI is installed and reports the expected version.
 * Throws a StepError with an actionable message when anything is missing or off-version.
 */
export function ensureCopilotDeliver({ log = () => {} } = {}) {
  const cli = resolveCli();
  if (cli === null) {
    throw new StepError(
      'The pinned copilot-deliver CLI is not installed.\n' +
        'Expected node_modules/copilot-deliver (pinned git dependency ' +
        PINNED_COMMIT_SHORT +
        ').\n' +
        'Run: pnpm install   (the dependency builds itself through its upstream prepare script)',
    );
  }

  log(`Running ${cli.source} --version ...`);
  const versionRun = run(cli.command, [...cli.args, '--version'], { allowFailure: true });
  if (!versionRun.ok) {
    const stderr = versionRun.result?.stderr ?? '';
    throw new StepError(
      'The pinned copilot-deliver CLI is installed but --version failed.' +
        (stderr ? `\n${String(stderr).trim()}` : ''),
      { command: cli.command, args: cli.args, result: versionRun.result },
    );
  }

  const version = versionRun.stdout.trim();
  if (version !== EXPECTED_VERSION) {
    throw new StepError(
      `Unexpected copilot-deliver version: expected ${EXPECTED_VERSION}, got ${version || '<empty>'}.` +
        `\nThis repository pins upstream commit ${PINNED_COMMIT} (v${EXPECTED_VERSION}).` +
        `\nRe-run: pnpm install`,
    );
  }

  const packageVersion = installedPackageVersion();
  if (packageVersion !== null && packageVersion !== EXPECTED_VERSION) {
    throw new StepError(
      `Installed copilot-deliver package version ${packageVersion} does not match the pinned version ${EXPECTED_VERSION}.`,
    );
  }

  return {
    ok: true,
    version,
    commit: PINNED_COMMIT,
    commitShort: PINNED_COMMIT_SHORT,
    source: cli.source,
    packageVersion,
  };
}

/** Re-run `pnpm install` so the pinned git dependency is (re)built by its own prepare script. */
export function reinstallPinnedDependency({ log = () => {} } = {}) {
  const pnpm = resolvePnpm();
  log('Re-running pnpm install for the pinned copilot-deliver dependency ...');
  run(pnpm.command, [...pnpm.prefixArgs, 'install'], { cwd: REPO_ROOT, stdio: 'inherit' });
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
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }

  if (options.help) {
    process.stdout.write(
      [
        'Usage: node scripts/ensure-copilot-deliver.mjs [--force] [--json]',
        '',
        `  --force  Re-run pnpm install for the pinned git dependency (it builds itself)`,
        `  --json   Print a machine-readable result`,
        '',
        `Pinned upstream commit: ${PINNED_COMMIT} (v${EXPECTED_VERSION})`,
        '',
      ].join('\n'),
    );
    return 0;
  }

  const log = options.json ? () => {} : (msg) => process.stdout.write(`${msg}\n`);

  try {
    if (options.force) {
      reinstallPinnedDependency({ log });
    }
    const result = ensureCopilotDeliver({ log });
    if (options.json) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      process.stdout.write(
        [
          `copilot-deliver ${result.version} ready (pinned commit ${result.commitShort})`,
          `  cli: ${result.source}`,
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

export { REPO_ROOT };
