// Algevia 4.0 Release Z (G09): the parts of Home. Each one shows what another page computes, with the same functions, and
// leads there; none keeps a number of its own (docs/ASSESSMENT.md §37).
import { useMemo, useState } from 'react';
import { Brain, CalendarClock, Flame, Target, type LucideIcon } from 'lucide-react';
import '../../i18n/home.strings.ts';
import { dateKey } from '../../learning/daily.ts';
import { goalOrder, LEARNING_GOALS_ID, normalizeLearningGoals } from '../../learning/plan.ts';
import { useItems, type PersonalItem } from '../../learning/store.ts';
import { useToday } from '../../learning/timer.ts';
import type { Widget } from '../../settings/layout.ts';
import { useKnowledge, type Knowledge } from '../knowledge.ts';

/** On a wide screen a row holds four small parts, two middle ones or one large one; an incomplete row is filled. */
const SMALL = 'basis-full grow sm:basis-[calc(50%-1rem)] lg:basis-[calc(25%-1rem)]';
const MIDDLE = 'basis-full grow-[2] lg:basis-[calc(50%-1rem)]';
const LARGE = 'basis-full';
export const WIDGET: Record<Widget, { title: string; size: string; icon?: LucideIcon }> = {
  continue: { title: 'home.continue', size: MIDDLE },
  lessons: { title: 'home.lessons', size: MIDDLE },
  reviews: { title: 'home.reviews', size: SMALL, icon: CalendarClock },
  daily: { title: 'home.daily', size: SMALL, icon: Target },
  practice: { title: 'home.recommended', size: SMALL, icon: Brain },
  goals: { title: 'home.goals', size: SMALL, icon: Flame },
  sections: { title: 'home.sections', size: LARGE },
  puzzles: { title: 'resume.title', size: MIDDLE },
  results: { title: 'home.results', size: MIDDLE },
  library: { title: 'home.widget.library', size: LARGE },
  recent: { title: 'home.widget.recent', size: MIDDLE },
  datasets: { title: 'dash.statusTable', size: LARGE },
  concepts: { title: 'home.concepts', size: MIDDLE },
  diagnostic: { title: 'nav.diagnostic', size: MIDDLE },
};

/** The records of this device, read once for all parts. */
export interface HomeData {
  k: Knowledge;
  prefs: PersonalItem[];
  now: number;
  /** the calendar day of `now` */
  today: string;
}
export function useHome(): HomeData | null {
  const k = useKnowledge();
  const prefs = useItems('pref');
  const now = useToday();
  return useMemo(() => k && prefs && { k, prefs, now, today: dateKey(now) }, [k, prefs, now]);
}

/** The learner's goals, the nearest first. */
export const learningGoals = (h: HomeData) =>
  goalOrder(normalizeLearningGoals(h.prefs.find((i) => i.id === LEARNING_GOALS_ID)?.data));
/** Beside three small parts a list of goals would make the whole row high: it is a middle part then. */
export const sizeOf = (w: Widget, h: HomeData | null): string =>
  w === 'goals' && h && learningGoals(h).length ? MIDDLE : WIDGET[w].size;

/** Preparing exercises takes a moment and can fail: one action at a time, and a reason when nothing opens. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const run = (open: () => Promise<boolean>, nothing: string) => {
    setBusy(true);
    setNotice(null);
    void open()
      .catch(() => false)
      .then((ok) => {
        setBusy(false);
        if (!ok) setNotice(nothing);
      });
  };
  return { busy, notice, run };
}
