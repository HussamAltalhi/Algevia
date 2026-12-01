// R-012: the licence check must fail when an installed dependency's licence is not on the allow-list (or missing),
// so CI and the regression gate stop on it. Runs the real script against small installed trees in a temp folder.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../../scripts/license-report.mjs');
const made: string[] = [];

/** package.json + node_modules/<name>/package.json for each dependency (license omitted when undefined). */
function installedTree(deps: Record<string, string | undefined>): string {
  const dir = mkdtempSync(join(tmpdir(), 'algevia-licences-'));
  made.push(dir);
  const dependencies = Object.fromEntries(Object.keys(deps).map((name) => [name, '1.0.0']));
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ name: 'fixture', version: '1.0.0', private: true, dependencies }),
  );
  for (const [name, license] of Object.entries(deps)) {
    mkdirSync(join(dir, 'node_modules', name), { recursive: true });
    writeFileSync(
      join(dir, 'node_modules', name, 'package.json'),
      JSON.stringify({ name, version: '1.0.0', ...(license ? { license } : {}) }),
    );
  }
  return dir;
}
// --no-report: check only, so a fixture never replaces the real report in reports/local/latest/
const check = (cwd: string) => spawnSync(process.execPath, [SCRIPT, '--no-report'], { cwd, encoding: 'utf8' });

afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe('licence check (R-012)', () => {
  it('passes when every licence is on the allow-list', () => {
    const r = check(installedTree({ 'ok-mit': 'MIT', 'ok-font': 'OFL-1.1' }));
    expect(r.status, r.stdout + r.stderr).toBe(0);
  });

  it('fails and names each package whose licence is not on the allow-list or is missing', () => {
    const r = check(installedTree({ 'ok-mit': 'MIT', 'copyleft-gpl': 'GPL-3.0-only', 'no-licence': undefined }));
    const out = r.stdout + r.stderr;
    expect(r.status, out).toBe(1);
    expect(out).toContain('copyleft-gpl@1.0.0: GPL-3.0-only');
    expect(out).toContain('no-licence@1.0.0: UNKNOWN');
    expect(out).not.toContain('ok-mit@1.0.0');
  });
}, 60_000);
