// Algevia 3.5 Release O (D-77): the generators of mathematics dataset 3.2.0 (names in src/engines/catalog.ts). Each documents its
// purpose, levels, prerequisites, answer form and independent verification at the top of its file; its steps are
// re-derived by scripts/verify/m32/<id>.py and its answers by SymPy (verify_corpus_sympy.py).
import type { CategoryEngine } from '../common.ts';
import { statEngine } from './statistics.ts';
import { expoEngine } from './exponents.ts';
import { seqEngine } from './sequences.ts';
import { diffEngine } from './differential.ts';
import { integEngine } from './integral.ts';
import { trigEngine } from './trigonometry.ts';
import { optEngine } from './optimisation.ts';
import { numerEngine } from './numerical.ts';
import { propEngine } from './proplogic.ts';
import { boolEngine } from './boolean.ts';
import { setEngine } from './setops.ts';
import { graphEngine } from './graphs.ts';
import { linalgEngine } from './linalg.ts';

export const M32_ENGINES: CategoryEngine[] = [
  statEngine,
  expoEngine,
  seqEngine,
  diffEngine,
  integEngine,
  trigEngine,
  optEngine,
  numerEngine,
  propEngine,
  boolEngine,
  setEngine,
  graphEngine,
  linalgEngine,
];
