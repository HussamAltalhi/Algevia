// Where tests and tools write their results (AUD-018).
//
//   ordinary run         → reports/local/latest/…   git-ignored: running tests or tools never changes tracked files
//   ALGEVIA_EVIDENCE=1   → reports/…                 refreshes the tracked evidence, on purpose only
//
// Both folders use the same layout (data/, screenshots/, pdf-samples/, visual/, …), so one result can also be copied
// into reports/ by hand. Tools whose output describes published data (a full corpus build, SymPy with --stamp) write
// the tracked evidence themselves — see docs/DECISION_LOG.md D-29. The Python verifier and the Windows scripts follow
// the same rule in their own language.
import { mkdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const EVIDENCE_DIR = join(REPO_ROOT, 'reports');
export const RUN_DIR = join(REPO_ROOT, 'reports', 'local', 'latest');

/** True when this run should refresh the tracked evidence under reports/ (ALGEVIA_EVIDENCE=1). */
export const refreshingEvidence = (env: Record<string, string | undefined> = process.env): boolean =>
  env.ALGEVIA_EVIDENCE === '1';

/** Absolute path of a result file, e.g. outputPath('data/e2e-results.json'). Creates its folder. */
export function outputPath(file: string, evidence = refreshingEvidence()): string {
  const path = join(evidence ? EVIDENCE_DIR : RUN_DIR, file);
  mkdirSync(dirname(path), { recursive: true });
  return path;
}

/** Absolute path of a result folder, ending with a separator, e.g. outputDir('screenshots') + 'name.png'. Creates it. */
export function outputDir(folder: string, evidence = refreshingEvidence()): string {
  const path = join(evidence ? EVIDENCE_DIR : RUN_DIR, folder);
  mkdirSync(path, { recursive: true });
  return path + sep;
}

/** Repository-relative form of a path, for messages. */
export const shown = (path: string): string => relative(REPO_ROOT, path).split(sep).join('/');
