// Algevia 3.0 Release E (D-63, D-67): Graphing & Visualisation. Five tools — functions, calculus, linear algebra,
// probability, discrete mathematics — that draw the actual mathematics: curves are sampled from the parsed
// expression, derivatives are symbolic, integrals show exactly the rectangles they sum, probabilities are exact
// fractions beside a seeded simulation, and graph/logic/automaton results come from the algorithms themselves.
// Nothing typed is ever executed as code (src/viz/expr.ts). Everything works offline.
import { useCallback, useState } from 'react';
import { Card, Field, Select, useT } from '../kit.tsx';
import { PageHeader, Tabs } from '../parts.tsx';
import Distributions from '../viz/Distributions.tsx';
import Vectors3D from '../viz/Vectors3D.tsx';
import { VIZ_TOOLS, type VizTool } from '../viz/tools.ts';
import { useHashChoice } from '../useHashParam.ts';
import FunctionsTool from '../viz/FunctionsTool.tsx';
import CalculusTool from '../viz/CalculusTool.tsx';
import LinearTool from '../viz/LinearTool.tsx';
import ProbabilityTool from '../viz/ProbabilityTool.tsx';
import TruthTool from '../viz/TruthTool.tsx';
import GraphTool from '../viz/GraphTool.tsx';
import AutomatonTool from '../viz/AutomatonTool.tsx';

// ------------------------------------------------------------------ discrete mathematics
type DiscMode = 'truth' | 'graph' | 'automaton';
function DiscreteTool() {
  const t = useT();
  const [mode, setMode] = useState<DiscMode>('truth');
  return (
    <div className="flex flex-col gap-3">
      <Field label={t('viz.disc.mode')} className="max-w-xs">
        <Select value={mode} onChange={(e) => setMode(e.target.value as DiscMode)} data-testid="disc-mode">
          {(['truth', 'graph', 'automaton'] as const).map((m) => (
            <option key={m} value={m}>
              {t(`viz.disc.${m}`)}
            </option>
          ))}
        </Select>
      </Field>
      {mode === 'truth' ? <TruthTool /> : mode === 'graph' ? <GraphTool /> : <AutomatonTool />}
    </div>
  );
}

export default function VizPage() {
  const t = useT();
  const [tool, setTool] = useState<VizTool>('functions');
  useHashChoice(
    't',
    useCallback((x) => {
      if ((VIZ_TOOLS as readonly string[]).includes(x)) setTool(x as VizTool);
    }, []),
  );
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="viz" title={t('nav.viz')} />
      <Tabs
        label={t('nav.viz')}
        testId="viz-tabs"
        value={tool}
        onChange={setTool}
        items={VIZ_TOOLS.map((id) => ({ id, label: t(`viz.tool.${id}`) }))}
      />
      <Card>
        {tool === 'functions' && <FunctionsTool />}
        {tool === 'calculus' && <CalculusTool />}
        {tool === 'linear' && <LinearTool />}
        {tool === 'vectors' && <Vectors3D />}
        {tool === 'probability' && (
          <div className="flex flex-col gap-4">
            <ProbabilityTool />
            <Distributions />
          </div>
        )}
        {tool === 'discrete' && <DiscreteTool />}
      </Card>
      <p className="text-xs text-sub">{t('viz.offlineNote')}</p>
    </div>
  );
}
