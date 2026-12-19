// Algevia 3.5 Release O (D-77): the categories of mathematics dataset 3.2.0, in id order. Each engine documents its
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

export interface M32Entry {
  engine: CategoryEngine;
  slug: string;
  group:
    'statistics' | 'logic' | 'graphs' | 'analysis' | 'numerical' | 'trigonometry' | 'algebra' | 'discrete' | 'eigen';
  nameEn: string;
  nameAr: string;
  target: number;
}

export const M32_ENGINES: M32Entry[] = [
  {
    engine: statEngine,
    slug: 'descriptive-statistics',
    group: 'statistics',
    nameEn: 'Descriptive Statistics',
    nameAr: 'الإحصاء الوصفي',
    target: 2500,
  },
  {
    engine: expoEngine,
    slug: 'exponents-logarithms',
    group: 'algebra',
    nameEn: 'Exponents and Logarithms',
    nameAr: 'الأسس واللوغاريتمات',
    target: 2500,
  },
  {
    engine: seqEngine,
    slug: 'sequences-series',
    group: 'algebra',
    nameEn: 'Sequences and Series',
    nameAr: 'المتتاليات والمتسلسلات',
    target: 2500,
  },
  {
    engine: diffEngine,
    slug: 'differential-calculus',
    group: 'analysis',
    nameEn: 'Differential Calculus',
    nameAr: 'حساب التفاضل',
    target: 2500,
  },
  {
    engine: integEngine,
    slug: 'integral-calculus',
    group: 'analysis',
    nameEn: 'Integral Calculus',
    nameAr: 'حساب التكامل',
    target: 2500,
  },
  {
    engine: trigEngine,
    slug: 'trigonometry',
    group: 'trigonometry',
    nameEn: 'Trigonometry',
    nameAr: 'حساب المثلثات',
    target: 2500,
  },
  {
    engine: optEngine,
    slug: 'optimisation-linear-programming',
    group: 'analysis',
    nameEn: 'Optimisation and Linear Programming',
    nameAr: 'الأمثلية والبرمجة الخطية',
    target: 2500,
  },
  {
    engine: numerEngine,
    slug: 'numerical-methods',
    group: 'numerical',
    nameEn: 'Numerical Methods',
    nameAr: 'الطرق العددية',
    target: 2500,
  },
  {
    engine: propEngine,
    slug: 'propositional-logic',
    group: 'logic',
    nameEn: 'Propositional Logic',
    nameAr: 'منطق القضايا',
    target: 2500,
  },
  {
    engine: boolEngine,
    slug: 'boolean-algebra',
    group: 'logic',
    nameEn: 'Boolean Algebra',
    nameAr: 'الجبر البولياني',
    target: 2500,
  },
  {
    engine: setEngine,
    slug: 'set-operations',
    group: 'discrete',
    nameEn: 'Set Operations',
    nameAr: 'العمليات على المجموعات',
    target: 2500,
  },
  {
    engine: graphEngine,
    slug: 'graph-theory',
    group: 'graphs',
    nameEn: 'Graph Theory',
    nameAr: 'نظرية المخططات',
    target: 2500,
  },
  {
    engine: linalgEngine,
    slug: 'linear-algebra-extended',
    group: 'eigen',
    nameEn: 'Linear Algebra II',
    nameAr: 'الجبر الخطي ٢',
    target: 2500,
  },
];
