// Deterministic sweep of the hidden-password word search generator (wordsearch-password.ts): every language × size ×
// difficulty × theme-or-any × exact password length, over many seeds. It measures success and failure rates, generation
// time, duplicates and verifier failures, re-verifies every generated puzzle independently (verifyPasswordWordSearch)
// and regenerates every 10th one to check reproducibility. The supported-combination table WS_PASSWORD_SUPPORT in
// wordsearch-password.ts is derived from this sweep (printed at the end as a TypeScript literal).
//
// Usage (from app/frontend): node scripts/sweep-wordsearch-password.ts [--workers N] [--seeds N] [--theme-seeds N]
// Writes data/wordsearch-password-sweep.json and data/wordsearch-password-sweep.txt via outputPath (AUD-018).
//
// Rules: 100 seeds per combination without a theme and 50 per theme; a combination is supported when ≥ 99% of its
// seeds give a verified puzzle (100 seeds: at most 1 failure; 50 seeds: none). A combination stops at its first
// failure beyond that allowance (it is unsupported then, more seeds cannot change that). With a theme, a whole
// (language, theme, size, difficulty) row is supported only when every one of its lengths succeeded on all 50 seeds
// (300–450 seeds without a failure), so a length that passed by luck in an unreliable row is not listed. Times are
// wall-clock per call, measured while the worker threads run in parallel, so they are upper bounds of a single-thread
// call.
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { outputPath, shown } from './evidence.ts';
import type { DictEntry, Lang } from '../src/engines/puzzles/crossword.ts';
import {
  WS_DIFFICULTIES,
  WS_SIZES,
  candidateWords,
  letters,
  type WsDifficulty,
  type WsSize,
} from '../src/engines/puzzles/wordsearch.ts';
import {
  WS_PASSWORD_VERSION,
  buildPasswordWordSearch,
  checkPasswordReproducible,
  isValidPasswordWordSearch,
  verifyPasswordWordSearch,
} from '../src/engines/puzzles/wordsearch-password.ts';

const DICT_VERSION = '3.0';
const SUCCESS_THRESHOLD = 0.99;
const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};

interface Combo {
  language: Lang;
  size: WsSize;
  difficulty: WsDifficulty;
  theme: string | null;
  length: number;
  seeds: number;
}
interface ComboResult extends Combo {
  attempted: number;
  generated: number;
  failures: Record<string, number>;
  stoppedEarly: boolean;
  meanMs: number;
  worstMs: number;
  meanWords: number;
  meanSharedCells: number;
  fingerprints: string[];
  verifierFailures: number;
  reproChecked: number;
  reproFailures: number;
}

const loadDict = (l: Lang) =>
  JSON.parse(readFileSync(`public/data/dictionaries/${l}-3.json`, 'utf8')).entries as DictEntry[];

function runCombo(entries: DictEntry[], c: Combo): ComboResult {
  const allowed = Math.floor(c.seeds * (1 - SUCCESS_THRESHOLD) + 1e-9);
  const r: ComboResult = {
    ...c,
    attempted: 0,
    generated: 0,
    failures: {},
    stoppedEarly: false,
    meanMs: 0,
    worstMs: 0,
    meanWords: 0,
    meanSharedCells: 0,
    fingerprints: [],
    verifierFailures: 0,
    reproChecked: 0,
    reproFailures: 0,
  };
  let total = 0;
  let failed = 0;
  for (let s = 0; s < c.seeds; s++) {
    const seed = `sweep-${s}`;
    const t = performance.now();
    const out = buildPasswordWordSearch(entries, { ...c, seed });
    const ms = performance.now() - t;
    total += ms;
    r.worstMs = Math.max(r.worstMs, ms);
    r.attempted++;
    if (!out.puzzle) {
      r.failures[out.failure] = (r.failures[out.failure] ?? 0) + 1;
      if (++failed > allowed) {
        r.stoppedEarly = s < c.seeds - 1;
        break;
      }
      continue;
    }
    const p = out.puzzle;
    r.generated++;
    r.fingerprints.push(p.fingerprint);
    if (!isValidPasswordWordSearch(verifyPasswordWordSearch(p))) r.verifierFailures++;
    if (s % 10 === 0) {
      r.reproChecked++;
      if (!isValidPasswordWordSearch(checkPasswordReproducible(entries, p))) r.reproFailures++;
    }
    r.meanWords += p.words.length;
    const seen = new Map<string, number>();
    for (const w of p.words)
      for (let k = 0; k < letters(w.norm).length; k++) {
        const key = `${w.r + w.dr * k},${w.c + w.dc * k}`;
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    r.meanSharedCells += [...seen.values()].filter((v) => v > 1).length;
  }
  r.meanMs = total / Math.max(1, r.attempted);
  if (r.generated) {
    r.meanWords /= r.generated;
    r.meanSharedCells /= r.generated;
  }
  return r;
}

if (!isMainThread) {
  const dict = { ar: loadDict('ar'), en: loadDict('en') };
  parentPort!.on('message', (c: Combo | null) => {
    if (c === null) process.exit(0);
    parentPort!.postMessage(runCombo(dict[c.language], c));
  });
} else {
  const seedsAny = arg('seeds', 100);
  const seedsTheme = arg('theme-seeds', 50);
  const workers = arg('workers', Math.max(1, Math.min(8, availableParallelism() - 2)));
  const combos: Combo[] = [];
  for (const language of ['ar', 'en'] as const) {
    const entries = loadDict(language);
    const themes = [...new Set(entries.map((e) => e.category))].sort();
    for (const size of WS_SIZES) {
      // lengths that have a password word (any category); at most one password cell per row
      const lens = new Set(candidateWords(entries, { language, size, theme: null }).map((x) => letters(x.norm).length));
      const lengths = [...lens].filter((l) => l >= 3 && l <= size).sort((a, b) => a - b);
      for (const difficulty of WS_DIFFICULTIES)
        for (const theme of [null, ...themes])
          for (const length of lengths)
            combos.push({ language, size, difficulty, theme, length, seeds: theme ? seedsTheme : seedsAny });
    }
  }
  // heavy combinations first, so the pool stays busy to the end
  const order = combos.map((c, i) => ({ c, i })).sort((a, b) => b.c.size - a.c.size || a.i - b.i);
  const results: ComboResult[] = new Array(combos.length);
  const t0 = performance.now();
  let next = 0;
  let done = 0;
  await new Promise<void>((resolve, reject) => {
    for (let w = 0; w < workers; w++) {
      const worker = new Worker(new URL(import.meta.url));
      const feed = () => {
        if (next < order.length) {
          const { c } = order[next++];
          worker.postMessage(c);
        } else worker.postMessage(null);
      };
      worker.on('message', (r: ComboResult) => {
        const i = combos.findIndex(
          (c) =>
            c.language === r.language &&
            c.size === r.size &&
            c.difficulty === r.difficulty &&
            c.theme === r.theme &&
            c.length === r.length,
        );
        results[i] = r;
        if (++done % 200 === 0 || done === combos.length)
          console.log(`${done}/${combos.length} combinations, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
        if (done === combos.length) resolve();
        feed();
      });
      worker.on('error', reject);
      feed();
    }
  });

  // support table: lengths with ≥ 99% success over the full number of seeds; with a theme, a (size, difficulty) row
  // counts only as a whole: every length of the row must succeed on every seed, otherwise the row is unsupported
  const support: Record<string, Record<string, Record<string, number[]>>> = { ar: {}, en: {} };
  const passed = (r: ComboResult) => r.attempted === r.seeds && r.generated / r.seeds >= SUCCESS_THRESHOLD;
  const rowKey = (r: ComboResult) => `${r.language}/${r.theme ?? '*'}/${r.size}/${r.difficulty}`;
  const failedRows = new Set(results.filter((r) => r.theme && !passed(r)).map(rowKey));
  const supported = (r: ComboResult) => passed(r) && !failedRows.has(rowKey(r));
  for (const r of results)
    if (supported(r)) {
      const t = r.theme ?? '*';
      const k = `${r.size}${r.difficulty[0]}`;
      ((support[r.language][t] ??= {})[k] ??= []).push(r.length);
    }
  const fpSeen = new Map<string, number>();
  for (const r of results) for (const fp of r.fingerprints) fpSeen.set(fp, (fpSeen.get(fp) ?? 0) + 1);
  const duplicates = [...fpSeen.values()].reduce((a, v) => a + v - 1, 0);
  const sum = (f: (r: ComboResult) => number, rs = results) => rs.reduce((a, r) => a + f(r), 0);
  const attempted = sum((r) => r.attempted);
  const generated = sum((r) => r.generated);
  const sup = results.filter(supported);
  const supAttempted = sum((r) => r.attempted, sup);
  const supGenerated = sum((r) => r.generated, sup);
  const meanMs = sum((r) => r.meanMs * r.attempted) / attempted;
  const supMeanMs = sum((r) => r.meanMs * r.attempted, sup) / Math.max(1, supAttempted);
  const worst = results.reduce((a, r) => (r.worstMs > a.worstMs ? r : a), results[0]);
  const supWorst = sup.reduce((a, r) => (r.worstMs > a.worstMs ? r : a), sup[0]);
  const failures: Record<string, number> = {};
  for (const r of results) for (const [k, v] of Object.entries(r.failures)) failures[k] = (failures[k] ?? 0) + v;
  const label = (r: ComboResult) => `${r.language} ${r.size} ${r.difficulty} ${r.theme ?? '*'} L${r.length}`;
  const unsupportedAny = results.filter((r) => !r.theme && !supported(r)).map(label);
  const summary = {
    generatorVersion: WS_PASSWORD_VERSION,
    dictionaryVersion: DICT_VERSION,
    seedsPerCombination: { noTheme: seedsAny, theme: seedsTheme },
    successThreshold: SUCCESS_THRESHOLD,
    workers,
    combinations: combos.length,
    supportedCombinations: sup.length,
    attempted,
    generated,
    failureRate: (attempted - generated) / attempted,
    failures,
    supportedOnly: {
      attempted: supAttempted,
      generated: supGenerated,
      failureRate: (supAttempted - supGenerated) / Math.max(1, supAttempted),
      meanMs: supMeanMs,
      worstMs: supWorst?.worstMs ?? 0,
      worstCombination: supWorst ? label(supWorst) : null,
    },
    meanMs,
    worstMs: worst.worstMs,
    worstCombination: label(worst),
    duplicates,
    verifierFailures: sum((r) => r.verifierFailures),
    reproducibilityChecked: sum((r) => r.reproChecked),
    reproducibilityFailures: sum((r) => r.reproFailures),
    unsupportedWithoutTheme: unsupportedAny,
    elapsedS: (performance.now() - t0) / 1000,
  };
  const file = outputPath('data/wordsearch-password-sweep.json');
  writeFileSync(
    file,
    JSON.stringify(
      {
        summary,
        support,
        results: results.map(({ fingerprints, ...r }) => ({ ...r, distinct: new Set(fingerprints).size })),
      },
      null,
      1,
    ) + '\n',
  );
  const lines = [
    `Hidden-password word search sweep — ${WS_PASSWORD_VERSION}, dictionary ${DICT_VERSION}`,
    `${combos.length} combinations (${seedsAny} seeds without theme, ${seedsTheme} per theme; supported ≥ ${SUCCESS_THRESHOLD * 100}%): ${sup.length} supported`,
    `attempted ${attempted}, generated ${generated}, failure rate ${(summary.failureRate * 100).toFixed(2)}% (${JSON.stringify(failures)})`,
    `supported combinations only: attempted ${supAttempted}, generated ${supGenerated}, failure rate ${(summary.supportedOnly.failureRate * 100).toFixed(3)}%, mean ${supMeanMs.toFixed(1)} ms, worst ${summary.supportedOnly.worstMs.toFixed(0)} ms (${summary.supportedOnly.worstCombination})`,
    `all: mean ${meanMs.toFixed(1)} ms, worst ${worst.worstMs.toFixed(0)} ms (${label(worst)})`,
    `duplicates ${duplicates}, verifier failures (ambiguous/invalid) ${summary.verifierFailures}, reproducibility ${summary.reproducibilityChecked - summary.reproducibilityFailures}/${summary.reproducibilityChecked}`,
    `unsupported without theme: ${unsupportedAny.length ? unsupportedAny.join(', ') : 'none'}`,
    `elapsed ${summary.elapsedS.toFixed(0)} s with ${workers} worker threads`,
  ];
  writeFileSync(outputPath('data/wordsearch-password-sweep.txt'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  // the table as wordsearch-password.ts stores it: [shortest, longest] per row (the lengths of a row are contiguous)
  const ranges: Record<string, Record<string, Record<string, [number, number]>>> = { ar: {}, en: {} };
  for (const [l, themes] of Object.entries(support))
    for (const [t, rows] of Object.entries(themes))
      for (const [k, lens] of Object.entries(rows)) {
        lens.sort((a, b) => a - b);
        if (lens.some((x, i) => x !== lens[0] + i)) console.warn(`non-contiguous lengths: ${l} ${t} ${k} ${lens}`);
        (ranges[l][t] ??= {})[k] = [lens[0], lens[lens.length - 1]];
      }
  writeFileSync(outputPath('data/wordsearch-password-support.json'), JSON.stringify(ranges, null, 1) + '\n');
  console.log(`\nwritten: ${shown(file)}\n\nWS_PASSWORD_SUPPORT =`);
  console.log(JSON.stringify(ranges));
}
