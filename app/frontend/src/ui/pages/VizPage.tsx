// Graphing & Visualisation (Algevia 3.0 Release E, D-67): the graphs of functions, a laboratory with a page of its own, and
// the way to the drawings of the other laboratories. Four more tools stood here before there were laboratories; the old
// addresses (#/viz?t=calculus) lead to the views they became (Release AA, D-90).
import '../../i18n/labs.strings.ts';
import { useEffect } from 'react';
import { labHref, labOf } from '../../labs/registry.ts';
import { viewTitle } from '../../labs/views.ts';
import { useT } from '../kit.tsx';
import { textLink } from '../learn/shared.tsx';
import { useHashValue } from '../useHashParam.ts';
import { Entry } from './LabsPage.tsx';

const MOVED = new Map<string, readonly [lab: string, view: string]>(
  Object.entries({
    calculus: ['calculus', 'derivative'],
    linear: ['linear-algebra', 'plane'],
    vectors: ['linear-algebra', 'space'],
    probability: ['probability', 'dice'],
    discrete: ['digital-logic', 'circuit'],
  }),
);
const DRAWINGS: readonly (readonly [lab: string, view: string])[] = [
  ['calculus', 'derivative'],
  ['calculus', 'integral'],
  ['calculus', 'taylor'],
  ['linear-algebra', 'plane'],
  ['linear-algebra', 'space'],
  ['probability', 'dice'],
  ['probability', 'distributions'],
  ['statistics', 'regression'],
  ['optimization', 'linear-programme'],
  ['numerical-methods', 'roots'],
  ['algorithms', 'graph'],
  ['digital-logic', 'circuit'],
  ['automata', 'dfa'],
];

export default function VizPage() {
  const t = useT();
  const moved = MOVED.get(useHashValue('t') ?? '');
  const to = moved && labHref(labOf(moved[0])!, moved[1]);
  useEffect(() => {
    if (to) location.replace(to); // "Back" leads to the page before the old address
  }, [to]);
  if (to) return null;
  return (
    <div className="flex flex-col gap-6">
      <Entry x={labOf('functions')!} />
      <section aria-labelledby="drawings" className="no-print">
        <h2 id="drawings" className="mb-1 text-sm font-semibold">
          {t('labs.drawings')}
        </h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" data-testid="drawings">
          {DRAWINGS.map(([lab, view]) => {
            const x = labOf(lab)!;
            return (
              <li key={lab + view}>
                <a href={labHref(x, view)} className={textLink}>
                  {viewTitle(x, view)[t.lang]}
                </a>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
