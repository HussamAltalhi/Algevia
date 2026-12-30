// Home: the parts the learner chose, in the learner's order (H03; Algevia 4.0 Release Z, G09). What a part shows is in
// src/ui/home/, the arrangement in src/settings/layout.ts.
import { Suspense, useState, type ComponentType } from 'react';
import { LayoutGrid } from 'lucide-react';
import { loadAllRoots } from '../../data/corpus.ts';
import { useLoaded } from '../../learn/content.ts';
import { useLayout, visible, type Widget } from '../../settings/layout.ts';
import { Continue, Puzzles, Recent, Results } from '../home/Activity.tsx';
import { Daily, Goals, Practice, Reviews } from '../home/Day.tsx';
import { datasetGroups, Datasets, Library, Sections } from '../home/Library.tsx';
import { Waiting } from '../home/Part.tsx';
import { sizeOf, useHome, type HomeData } from '../home/widgets.ts';
import { Btn, useT } from '../kit.tsx';
import { fmtDay } from '../learning.tsx';
import { useOnline } from '../offlineShell.ts';
import { EmptyState, PageHeader } from '../parts.tsx';
import { HomeLayout } from './HomeLayout.tsx';
import { later } from '../later.ts';

// keep in step with package.json
const APP_VERSION = '4.0.0';

const learning = <K extends 'Lessons' | 'Concepts' | 'Diagnostic'>(name: K) =>
  later(() => import('../home/Learning.tsx').then((m) => ({ default: m[name] })));

/** The parts that show records of this device, and those that do not. */
const PERSONAL: Partial<Record<Widget, ComponentType<{ h: HomeData }>>> = {
  continue: Continue,
  lessons: learning('Lessons'),
  reviews: Reviews,
  daily: Daily,
  practice: Practice,
  goals: Goals,
  puzzles: Puzzles,
  results: Results,
  concepts: learning('Concepts'),
  diagnostic: learning('Diagnostic'),
};
const GENERAL: Partial<Record<Widget, ComponentType>> = {
  sections: Sections,
  library: Library,
  recent: Recent,
  datasets: Datasets,
};

function Content({ w, h }: { w: Widget; h: HomeData | null }) {
  const General = GENERAL[w];
  if (General) return <General />;
  const Personal = PERSONAL[w]!;
  return h ? (
    <Suspense fallback={<Waiting w={w} />}>
      <Personal h={h} />
    </Suspense>
  ) : (
    <Waiting w={w} />
  );
}

export default function Dashboard() {
  const t = useT();
  const h = useHome();
  const shown = visible(useLayout());
  const [arranging, setArranging] = useState(false);
  const roots = useLoaded(`roots ${useOnline()}`, loadAllRoots);
  const { base, exts, cs } = datasetGroups(roots.state === 'ready' ? roots.value : []);
  const versions = [
    `${t('dash.appVersion')}: ${APP_VERSION}`,
    `${t('dash.datasetVersion')}: ${[base, ...exts].map((r) => r?.datasetVersion ?? '…').join(' + ')}`,
    cs.length ? `${t('nav.cs')} ${cs.map((r) => r.datasetVersion).join(' + ')}` : '',
    base ? fmtDay(t, Date.parse(base.created)) : '',
  ];
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        route="dashboard"
        title={t('nav.home')}
        actions={
          <Btn onClick={() => setArranging(true)} data-testid="home-arrange">
            <LayoutGrid size={14} aria-hidden /> {t('home.arrange')}
          </Btn>
        }
      />
      <HomeLayout open={arranging} onClose={() => setArranging(false)} />
      {!shown.length && <EmptyState>{t('home.empty')}</EmptyState>}
      <div className="flex flex-wrap gap-4">
        {shown.map((w) => (
          <div key={w} className={`min-w-0 ${sizeOf(w, h)}`} data-widget={w}>
            <Content w={w} h={h} />
          </div>
        ))}
      </div>
      <p className="text-xs text-sub" data-testid="dash-versions">
        {versions.filter(Boolean).join(' · ')}
      </p>
      <p className="text-xs text-sub">{t('dash.storageNote')}</p>
    </div>
  );
}
