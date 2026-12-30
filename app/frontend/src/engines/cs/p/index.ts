// Algevia 3.5 Release P (D-78): the generators of the Computer Science dataset 1.2.0 (algevia-cs-12), CS17 onwards.
// Their names and targets stand in the catalogue (src/engines/catalog.ts).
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

export const CS12_ENGINES: CategoryEngine[] = [
  erEngine,
  fdEngine,
  sqlWritingEngine,
  graphAlgEngine,
  processesEngine,
  syncEngine,
  routingEngine,
  protocolsEngine,
  automata2Engine,
  languagesEngine,
  fundamentalsEngine,
  designEngine,
  testingEngine,
];
