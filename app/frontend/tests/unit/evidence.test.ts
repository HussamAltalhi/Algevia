// AUD-018: running tests or tools must not change tracked files. Results go to a git-ignored run folder that mirrors
// the layout of the tracked evidence in reports/; the tracked evidence is written only with ALGEVIA_EVIDENCE=1.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EVIDENCE_DIR,
  REPO_ROOT,
  RUN_DIR,
  outputDir,
  outputPath,
  refreshingEvidence,
  shown,
} from '../../scripts/evidence.ts';

const git = (...args: string[]) => execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' });
/** The subset of `paths` that the ignore rules match (check-ignore exits 1 when none is matched). `--no-index` also
 * tests tracked files against the rules, which plain check-ignore skips. */
function ignoredOf(paths: string[]): string[] {
  try {
    return git('check-ignore', '--no-index', '--', ...paths)
      .split('\n')
      .filter(Boolean);
  } catch (e) {
    if ((e as { status?: number }).status === 1) return [];
    throw e;
  }
}
const repoPath = (p: string) => relative(REPO_ROOT, p).split('\\').join('/');

describe('where test and tool results are written (AUD-018)', () => {
  it('an ordinary run writes to the git-ignored reports/local/latest/', () => {
    expect(refreshingEvidence({})).toBe(false);
    expect(refreshingEvidence({ ALGEVIA_EVIDENCE: 'true' })).toBe(false); // only the documented value switches
    const file = outputPath('data/e2e-results.json', false);
    expect(shown(file)).toBe('reports/local/latest/data/e2e-results.json');
    expect(ignoredOf([repoPath(file)])).toEqual([repoPath(file)]);
    expect(outputDir('screenshots', false)).toBe(
      join(RUN_DIR, 'screenshots') + (process.platform === 'win32' ? '\\' : '/'),
    );
  });

  it('ALGEVIA_EVIDENCE=1 writes the tracked evidence file itself', () => {
    expect(refreshingEvidence({ ALGEVIA_EVIDENCE: '1' })).toBe(true);
    const file = outputPath('data/e2e-results.json', true);
    expect(file).toBe(join(EVIDENCE_DIR, 'data', 'e2e-results.json'));
    expect(git('ls-files', '--error-unmatch', '--', repoPath(file)).trim()).toBe('reports/data/e2e-results.json');
  });

  it('every tracked evidence file has its ignored counterpart in the run folder', () => {
    const tracked = git(
      'ls-files',
      '--',
      'reports/data',
      'reports/screenshots',
      'reports/pdf-samples',
      'reports/dependency-license-report.md',
      'reports/sbom.cyclonedx.json',
    )
      .split('\n')
      .filter(Boolean);
    expect(tracked.length).toBeGreaterThanOrEqual(30);
    const counterparts = tracked.map((f) => repoPath(join(RUN_DIR, f.slice('reports/'.length))));
    expect(ignoredOf(counterparts)).toEqual(counterparts);
    expect(ignoredOf(tracked)).toEqual([]);
  });

  it('tracked evidence names no home folder of the machine that produced it', () => {
    // Refreshed evidence is published with the repository; a path such as C:\Users\<name>\… identifies the machine
    // and its user (D-21). The runners' JSON reports hold such paths, which is why they never leave the run folder.
    const files = git('ls-files', '--', 'reports')
      .split('\n')
      .filter((f) => /\.(json|md|html|txt|csv|xml)$/i.test(f));
    expect(files.length).toBeGreaterThanOrEqual(20);
    const home =
      /[A-Za-z]:(?:\\{1,2}|\/)Users(?:\\{1,2}|\/)(?!…)[^\\/"'\s…]+|(?:^|[\s"'(=`])\/(?:home|Users)\/[^/\s"'`]+\//m;
    expect(home.test('"configFile": "C:\\\\Users\\\\someone\\\\Algevia\\\\playwright.config.ts"')).toBe(true); // the guard bites
    expect(home.test('from `C:\\Users\\…\\Desktop\\9999`')).toBe(false); // an anonymised path is fine
    expect(files.filter((f) => home.test(readFileSync(join(REPO_ROOT, f), 'utf8')))).toEqual([]);
  });
});
