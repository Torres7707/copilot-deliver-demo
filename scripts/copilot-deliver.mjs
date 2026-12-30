#!/usr/bin/env node
/**
 * Thin wrapper so `node scripts/copilot-deliver.mjs <args>` behaves exactly like the
 * real copilot-deliver CLI, without requiring a global install.
 *
 * It materialises the pinned build via ensure-copilot-deliver.mjs, then forwards
 * every argument to the real CLI and exits with the child's status.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

import { ensureCopilotDeliver } from './ensure-copilot-deliver.mjs';

function main(argv) {
  const wantsJson = argv.includes('--json');

  let result;
  try {
    result = ensureCopilotDeliver({
      log: wantsJson ? () => {} : (msg) => process.stdout.write(`${msg}\n`),
    });
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }

  const child = spawnSync(process.execPath, [path.resolve(result.binPath), ...argv], {
    stdio: 'inherit',
    shell: false,
  });

  if (child.error) {
    process.stderr.write(`Failed to run copilot-deliver: ${child.error.message}\n`);
    return 1;
  }

  if (child.signal !== null) {
    process.stderr.write(`copilot-deliver terminated by signal ${child.signal}\n`);
    return 1;
  }

  return child.status === null ? 1 : child.status;
}

process.exitCode = main(process.argv.slice(2));
