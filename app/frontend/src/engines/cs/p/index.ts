// Algevia 3.5 Release P (D-78): the categories of the Computer Science dataset 1.2.0 (algevia-cs-12), CS17 onwards,
// in id order. The registry (src/engines/math/registry.ts) turns each entry into a CategoryInfo of dataset 'cs12'.
import type { CategoryEngine } from '../../math/common.ts';
import { automata2Engine } from './automata2.ts';
import { designEngine } from './design.ts';
import { erEngine } from './er.ts';
import { fdEngine } from './fd.ts';
import { fundamentalsEngine } from './fundamentals.ts';
import { graphAlgEngine } from './graphalg.ts';
import { languagesEngine } from './languages.ts';
import { processesEngine } from './processes.ts';
import { protocolsEngine } from './protocols.ts';
import { routingEngine } from './routing.ts';
import { sqlWritingEngine } from './sqlwriting.ts';
import { syncEngine } from './synchronisation.ts';
import { testingEngine } from './testing.ts';

export interface CsPEntry {
  engine: CategoryEngine;
  slug: string;
  group: 'cs-systems' | 'cs-data' | 'cs-algorithms' | 'cs-theory';
  nameEn: string;
  nameAr: string;
  target: number;
}

export const CS12_ENGINES: CsPEntry[] = [
  {
    engine: erEngine,
    slug: 'er-modelling',
    group: 'cs-data',
    nameEn: 'ER Modelling',
    nameAr: 'نمذجة الكيانات والارتباطات',
    target: 1000,
  },
  {
    engine: fdEngine,
    slug: 'functional-dependencies',
    group: 'cs-data',
    nameEn: 'Functional Dependencies',
    nameAr: 'الاعتماديات الوظيفية',
    target: 1000,
  },
  {
    engine: sqlWritingEngine,
    slug: 'sql-writing',
    group: 'cs-data',
    nameEn: 'SQL Lab: Writing Queries',
    nameAr: 'مختبر SQL: كتابة الاستعلامات',
    target: 1000,
  },
  {
    engine: graphAlgEngine,
    slug: 'graph-algorithms',
    group: 'cs-algorithms',
    nameEn: 'Graph Algorithms',
    nameAr: 'خوارزميات الرسوم البيانية',
    target: 1000,
  },
  {
    engine: processesEngine,
    slug: 'processes-threads',
    group: 'cs-systems',
    nameEn: 'Processes and Threads',
    nameAr: 'العمليات والخيوط',
    target: 1000,
  },
  {
    engine: syncEngine,
    slug: 'synchronisation',
    group: 'cs-systems',
    nameEn: 'Synchronisation and Deadlock',
    nameAr: 'التزامن والاستعصاء',
    target: 1000,
  },
  { engine: routingEngine, slug: 'routing', group: 'cs-systems', nameEn: 'Routing', nameAr: 'التوجيه', target: 1000 },
  {
    engine: protocolsEngine,
    slug: 'network-protocols',
    group: 'cs-systems',
    nameEn: 'Network Protocols',
    nameAr: 'بروتوكولات الشبكات',
    target: 1000,
  },
  {
    engine: automata2Engine,
    slug: 'automata-2',
    group: 'cs-theory',
    nameEn: 'Automata II: NFAs, Pushdown and Turing Machines',
    nameAr: 'الأوتوماتا 2: الأوتوماتا غير الحتمية وأوتوماتا المكدس وآلات تورنغ',
    target: 1000,
  },
  {
    engine: languagesEngine,
    slug: 'formal-languages',
    group: 'cs-theory',
    nameEn: 'Formal Languages',
    nameAr: 'اللغات الصورية',
    target: 1000,
  },
  {
    engine: fundamentalsEngine,
    slug: 'programming-fundamentals',
    group: 'cs-algorithms',
    nameEn: 'Programming Fundamentals',
    nameAr: 'أساسيات البرمجة',
    target: 1000,
  },
  {
    engine: designEngine,
    slug: 'design-principles',
    group: 'cs-algorithms',
    nameEn: 'Software Design Principles',
    nameAr: 'مبادئ تصميم البرمجيات',
    target: 1000,
  },
  {
    engine: testingEngine,
    slug: 'software-testing',
    group: 'cs-algorithms',
    nameEn: 'Software Testing',
    nameAr: 'اختبار البرمجيات',
    target: 1000,
  },
];
