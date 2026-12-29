// The check of a custom puzzle in the generation worker, with a time limit: a board with very few clues can take long.
import type { CustomCheck, CustomInput } from '../../engines/custom.ts';
import { loadDictionary } from '../../data/dictionaries.ts';
import { runInWorker } from '../../workers/client.ts';

export const CHECK_SECONDS = 20;
export async function checkInWorker(input: CustomInput): Promise<CustomCheck | 'timeout'> {
  const entries = input.kind === 'anagram' ? await loadDictionary(input.language) : [];
  const job = runInWorker<CustomCheck>({ type: 'custom', input, entries });
  let timer = 0;
  try {
    return await Promise.race([
      job.promise.then((r) => r.result),
      new Promise<'timeout'>((done) => (timer = window.setTimeout(() => done('timeout'), CHECK_SECONDS * 1000))),
    ]);
  } finally {
    window.clearTimeout(timer);
    job.promise.catch(() => undefined);
    job.cancel();
  }
}
