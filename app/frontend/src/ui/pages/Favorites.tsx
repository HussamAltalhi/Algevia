import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import type { Difficulty, Exercise } from '../../core/types.ts';
import { loadById } from '../../data/corpus.ts';
import { generators } from '../../engines/load.ts';
import { toggleFavorite, useFavorites } from '../../settings/store.ts';
import { Card, IconBtn, LevelBadge, useT } from '../kit.tsx';
import { MathTex, Steps } from '../math.tsx';
import { EmptyState, Loading, PageHeader } from '../parts.tsx';
import { Bookmarks } from '../learn/Bookmarks.tsx';
import { QuestionTex } from '../Diagram.tsx';

export default function Favorites() {
  const t = useT();
  const favs = useFavorites();
  const [items, setItems] = useState<(Exercise | null)[]>([]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  useEffect(() => {
    let alive = true;
    Promise.all(
      favs.map(async (f) => {
        try {
          if (!f.seed || !f.difficulty) return await loadById(f.id);
          const { regenerate } = await generators();
          const ex = regenerate(f.category, f.seed, f.difficulty as Difficulty);
          if (ex) ex.id = f.id;
          return ex;
        } catch {
          return null;
        }
      }),
    ).then((x) => alive && setItems(x));
    return () => {
      alive = false;
    };
  }, [favs]);
  return (
    <div className="flex flex-col gap-3">
      <PageHeader route="favorites" title={t('fav.title')} />
      <Bookmarks />
      <h2 className="mt-2 text-lg font-semibold">{t('fav.exercises')}</h2>
      {favs.length === 0 && (
        <EmptyState action={{ href: '#/math', label: t('nav.mathematics') }}>{t('fav.empty')}</EmptyState>
      )}
      {items.map((ex, i) =>
        ex ? (
          <Card key={ex.id}>
            <div className="mb-1 flex items-center gap-2 text-xs">
              <code className="text-sub">{ex.id}</code>
              <LevelBadge level={ex.difficulty} />
              <IconBtn
                label={t('practice.unfavorite')}
                onClick={() => toggleFavorite({ id: ex.id, category: ex.category, kind: 'math' })}
                className="h-6 w-6"
              >
                <Star size={14} fill="currentColor" />
              </IconBtn>
            </div>
            <p className="text-xs text-sub">{t(ex.question.instructionKey)}</p>
            <QuestionTex ex={ex} display />
            <button
              className="text-sm text-accent underline"
              onClick={() =>
                setOpen((s) => {
                  const n = new Set(s);
                  if (n.has(ex.id)) n.delete(ex.id);
                  else n.add(ex.id);
                  return n;
                })
              }
            >
              {open.has(ex.id) ? t('practice.hideSolution') : t('practice.showSolution')}
            </button>
            {open.has(ex.id) && (
              <div className="mt-2">
                <MathTex tex={ex.answer.latex} />
                <Steps steps={ex.solutionSteps} />
              </div>
            )}
          </Card>
        ) : (
          <Card key={favs[i]?.id ?? i}>
            <code>{favs[i]?.id}</code>
            <Loading lines={2} />
          </Card>
        ),
      )}
    </div>
  );
}
