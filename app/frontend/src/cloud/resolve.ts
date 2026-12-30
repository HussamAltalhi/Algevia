// O-09 / CL-004: a LocalStorage favourite ({id, category, seed?, difficulty?}) → a full exercise reference
// (docs/cloud/DATABASE_DESIGN.md §3). Only the reference is ever sent: id, fingerprint, generator and dataset version,
// seed for generated exercises, category and level — never the question, answer or worked solution.
//   - published exercise: the record from the public dataset (by id; works offline only if that part is downloaded);
//   - generated exercise: regenerated in the browser from its seed and level (always works offline).
import type { Difficulty } from '../core/types.ts';
import { loadById, loadRootManifest } from '../data/corpus.ts';
import { extraDatasetOf } from '../engines/catalog.ts';
import { generators } from '../engines/load.ts';
import type { FavRef } from '../settings/store.ts';
import type { ExerciseRef } from './protocol.ts';

export interface Resolution {
  resolved: { fav: FavRef; ref: ExerciseRef }[];
  unresolved: { id: string; reason: string }[];
}

export async function resolveFavorites(favs: FavRef[]): Promise<Resolution> {
  const out: Resolution = { resolved: [], unresolved: [] };
  if (favs.length === 0) return out;
  let datasetVersion: string | null = null;
  const dataset = async () => (datasetVersion ??= (await loadRootManifest()).datasetVersion);
  for (const fav of favs) {
    try {
      if (fav.seed && fav.difficulty) {
        const { regenerate } = await generators();
        const ex = regenerate(fav.category, fav.seed, fav.difficulty as Difficulty);
        if (!ex) {
          out.unresolved.push({ id: fav.id, reason: 'regeneration' });
          continue;
        }
        out.resolved.push({
          fav,
          ref: {
            kind: 'generated',
            exercise_id: fav.id,
            fingerprint: ex.fingerprint,
            generator_version: ex.generatorVersion,
            dataset_version: null,
            seed: fav.seed,
            category: fav.category,
            difficulty: fav.difficulty,
          },
        });
        continue;
      }
      const ex = await loadById(fav.id);
      if (!ex) {
        out.unresolved.push({ id: fav.id, reason: 'unknown' });
        continue;
      }
      out.resolved.push({
        fav,
        ref: {
          kind: 'corpus',
          exercise_id: ex.id,
          fingerprint: ex.fingerprint,
          generator_version: ex.generatorVersion,
          dataset_version: extraDatasetOf(ex.category)?.version ?? (await dataset()),
          seed: null,
          category: ex.category,
          difficulty: ex.difficulty,
        },
      });
    } catch {
      // offline and not downloaded, or the dataset could not be verified: retried at the next sync
      out.unresolved.push({ id: fav.id, reason: 'unavailable' });
    }
  }
  return out;
}
