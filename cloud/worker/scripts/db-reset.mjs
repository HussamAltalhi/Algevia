#!/usr/bin/env node
// Deterministic local database: removes the local D1 state of this package (cloud/worker/.wrangler/state only) and
// applies every migration with `wrangler d1 migrations apply --local`. Never touches a remote database.
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const state = join(WORKER, '.wrangler', 'state');
if (existsSync(state)) {
  rmSync(state, { recursive: true, force: true });
  console.log('removed local D1 state: cloud/worker/.wrangler/state');
}
const r = spawnSync(
  process.execPath,
  [
    join(WORKER, 'node_modules', 'wrangler', 'bin', 'wrangler.js'),
    'd1',
    'migrations',
    'apply',
    'algevia-personal-local',
    '--local',
  ],
  { cwd: WORKER, stdio: 'inherit', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } },
);
process.exit(r.status ?? 1);
