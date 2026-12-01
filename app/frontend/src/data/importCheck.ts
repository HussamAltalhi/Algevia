// AUD-012: an imported batch file is untrusted. Structural validation (io.ts) only proves the records are well formed;
// this module proves their content is genuine before they are shown:
//   - published exercises (C04-L3-000123) must be identical to the record in the published corpus;
//   - generated exercises (G-C04-L3-<fingerprint>) must be identical to the exercise regenerated from their seed;
//   - when the published copy cannot be loaded (offline, category not downloaded), the category's independent
//     verifier recomputes the answer from the data and the record is flagged: its displayed text was not compared.
// Anything else is rejected. The file's own "verification" claim is never trusted.
// R-011: a file exported before a corpus rebuild or a generator update no longer matches and is rejected too. For each
// rejected record with a trusted counterpart (same id published, or the same seed regenerated), that counterpart is
// returned as `current`, so the page can offer the current version of the file's exercises — never the file's content.
import type { Exercise, ImportCheck } from '../core/types.ts';
import { byId, regenerate } from '../engines/math/registry.ts';
import { loadById } from './corpus.ts';

export type RejectReason = 'modified' | 'regeneration' | 'unknown' | 'verifier';
export interface Rejected {
  index: number;
  id: string;
  reason: RejectReason;
  /** R-011: the trusted current version of this exercise (marked `importCheck: "current"`), when one exists. */
  current?: Exercise;
}
export interface ImportCheckResult {
  accepted: Exercise[];
  rejected: Rejected[];
}

const CORPUS_ID = /^(C\d{2}(?:-[AB])?)-L([1-5])-\d{6}$/;
const GENERATED_ID = /^G-(C\d{2}(?:-[AB])?)-L([1-5])-[0-9A-F]{10}$/;

/** JSON text with object keys sorted: equal content ⇒ equal text, whatever the key order in the file. */
function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, (x as Record<string, unknown>)[k]]),
        )
      : x,
  );
}

/** The record without the in-app import marker (it is never part of the trusted content). */
export function withoutImportMark(e: Exercise): Exercise {
  if (!e.provenance || !('importCheck' in e.provenance)) return e;
  const provenance = { ...e.provenance };
  delete provenance.importCheck;
  return { ...e, provenance };
}

const mark = (e: Exercise, check: ImportCheck): Exercise => ({
  ...e,
  provenance: { ...e.provenance, importCheck: check },
});
const same = (a: Exercise, b: Exercise) => canonical(withoutImportMark(a)) === canonical(withoutImportMark(b));

/** Re-run the category's independent verifier; the result replaces whatever the file claimed. */
function verifierCheck(e: Exercise): Exercise | null {
  try {
    const verification = byId(e.category).engine.verify(e);
    return verification.passed ? mark({ ...withoutImportMark(e), verification }, 'verifier') : null;
  } catch {
    return null;
  }
}

/** The exercise regenerated from the record's seed with the current generator (id re-derived), or null. */
function regenerated(e: Exercise): Exercise | null {
  try {
    const r = regenerate(e.category, e.seed, e.difficulty);
    if (!r) return null;
    r.id = `G-${r.category}-L${r.difficulty}-${r.fingerprint.slice(0, 10).toUpperCase()}`;
    return r;
  } catch {
    return null;
  }
}

/** Check every imported record; the whole file should be refused when anything is rejected (Practice does so).
 * `loadPublished` returns the published record, null when the id is not published, and throws when the published
 * data cannot be reached. */
export async function reverifyImported(
  list: Exercise[],
  loadPublished: (id: string) => Promise<Exercise | null> = loadById,
  onProgress?: (done: number) => void,
): Promise<ImportCheckResult> {
  const accepted: Exercise[] = [];
  const rejected: Rejected[] = [];
  // categories whose published data could not be reached during this import: go straight to the verifier instead of
  // retrying the network for every record (a 5,000-record file offline)
  const unreachable = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const reject = (reason: RejectReason, current?: Exercise) =>
      rejected.push({ index: i, id: e.id, reason, ...(current ? { current: mark(current, 'current') } : {}) });
    const corpus = CORPUS_ID.exec(e.id);
    const gen = GENERATED_ID.exec(e.id);
    if (corpus) {
      if (corpus[1] !== e.category || Number(corpus[2]) !== e.difficulty) {
        reject('modified');
        continue;
      }
      let published: Exercise | null;
      try {
        if (unreachable.has(e.category)) throw new Error('unreachable');
        published = await loadPublished(e.id);
      } catch {
        unreachable.add(e.category);
        const v = verifierCheck(e); // published copy unreachable: verify the mathematics, flag the record
        if (v) accepted.push(v);
        else reject('verifier');
        continue;
      }
      if (!published) reject('unknown');
      else if (!same(published, e)) reject('modified', published);
      else accepted.push(mark(published, 'corpus')); // a copy: the cached published record is never mutated
    } else if (gen) {
      const r = gen[1] === e.category && Number(gen[2]) === e.difficulty ? regenerated(e) : null;
      if (r && same(r, e)) accepted.push(mark(r, 'regenerated'));
      else reject('regeneration', r ?? undefined);
    } else reject('unknown');
    if (onProgress && (i + 1) % 100 === 0) {
      onProgress(i + 1);
      await new Promise((r) => setTimeout(r)); // keep the page responsive on large files
    }
  }
  return { accepted, rejected };
}

/** R-011: the batch to show when the user accepts the current versions — the file's order, each rejected record
 * replaced by its current version, an exercise held twice (before and after an update) kept once. Null when any
 * rejected record has no current version: the file is then refused as a whole. */
export function withCurrentVersions({ accepted, rejected }: ImportCheckResult): Exercise[] | null {
  if (rejected.some((x) => !x.current)) return null;
  const replaced = new Map(rejected.map((x) => [x.index, x.current!]));
  const out: Exercise[] = [];
  const seen = new Set<string>();
  for (let i = 0, a = 0; i < accepted.length + rejected.length; i++) {
    const e = replaced.get(i) ?? accepted[a++];
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
  }
  return out;
}
