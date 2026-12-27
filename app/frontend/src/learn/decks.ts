// Algevia 4.0 Release T (A06): the flashcards. Every card is read from the glossary, the formula library or the summary of
// the lesson that teaches a concept, so nothing is written twice; the card's id is the id of that entry.
import type { Bi, DomainReference } from './types.ts';

export const DECK_KINDS = ['terms', 'formulas', 'concepts'] as const;
export type DeckKind = (typeof DECK_KINDS)[number];
export interface Flashcard {
  id: string;
  kind: DeckKind;
  domain: string;
  front: Bi;
  /** the back: texts, or a formula */
  back: Bi[];
  tex?: string;
  /** where to read about it */
  lesson?: string;
}
export const cardsOf = (r: DomainReference): Flashcard[] => [
  ...r.terms.map((x): Flashcard => ({
    id: x.id,
    kind: 'terms',
    domain: r.id,
    front: x.term,
    back: [x.definition],
    lesson: x.lessons[0],
  })),
  ...r.formulas.map((x): Flashcard => ({
    id: x.id,
    kind: 'formulas',
    domain: r.id,
    front: x.name,
    back: x.conditions,
    tex: x.tex,
    lesson: x.lessons[0],
  })),
  ...r.concepts
    .filter((x) => x.recall?.length)
    .map((x): Flashcard => ({
      id: x.id,
      kind: 'concepts',
      domain: r.id,
      front: x.name,
      back: x.recall!,
      lesson: x.lesson,
    })),
];
