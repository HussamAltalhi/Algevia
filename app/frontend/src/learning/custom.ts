// Algevia 4.0 Release Y (F08, D-88): the owner's own puzzles. They are personal items of this device (kind
// "custom-puzzle", not a synchronised kind). A result of one names the stored puzzle in ref.params.custom; it stands in
// Results History, but it is not counted in metrics, records, streak, achievements or reports and is not synchronised:
// a puzzle whose solution its player wrote is no evidence, and no other device could rebuild it.
import type { CustomInput } from '../engines/custom.ts';
import type { LearningSession } from './types.ts';

export const CUSTOM_ITEM = 'custom-puzzle';
export const MAX_CUSTOM = 200;
export const MAX_TITLE = 60;
export interface CustomRecord {
  title: string;
  createdAt: number;
  input: CustomInput;
  /** the check of this input found a valid puzzle when it was saved; false = a draft, which cannot be played */
  ready: boolean;
  level?: number;
}
export const isCustom = (s: Pick<LearningSession, 'items'>): boolean => {
  const it = s.items[0];
  return !!it && it.kind !== 'math' && it.ref?.params?.custom != null;
};
