// Algevia 4.0 Release T (A06): flashcards with spaced repetition. The learner judges the own recall, so a review is kept
// apart from exercises: it never changes accuracy, mastery or the Mistake Bank (src/learn/records.ts).
import { useState } from 'react';
import { loadIndex, loadReferences, useLoaded } from '../../learn/content.ts';
import { cardsOf, DECK_KINDS, type DeckKind, type Flashcard } from '../../learn/decks.ts';
import { cardQueue, cardState, GRADES, reviewCard, useCardRecords, type Grade } from '../../learn/records.ts';
import type { LearnIndex } from '../../learn/types.ts';
import { Btn, Card, Field, MathTex, Select, useT } from '../kit.tsx';
import { fmtDay } from '../learning.tsx';
import { EmptyState, PageHeader, ProgressBar } from '../parts.tsx';
import { ReadingSelect, Say, Show, Txt, useWords } from './content.tsx';
import { lessonHref, MissingNote, textLink } from './shared.tsx';

function Round({ cards, onEnd }: { cards: Flashcard[]; onEnd: () => void }) {
  const t = useT();
  // the round is fixed when it starts; a card not known comes back at its end
  const [queue, setQueue] = useState(cards);
  const [turned, setTurned] = useState(false);
  const [count, setCount] = useState<Record<Grade, number>>({ again: 0, hard: 0, good: 0 });
  const [seen, setSeen] = useState<string[]>([]);
  const c = queue[0];
  if (!c)
    return (
      <Card title={t('cards.finished')}>
        <p className="mb-3" data-testid="cards-result">
          {t('cards.result', { ...count })}
        </p>
        <Btn variant="primary" onClick={onEnd}>
          {t('cards.back')}
        </Btn>
      </Card>
    );
  const grade = (g: Grade) => {
    if (!seen.includes(c.id)) {
      void reviewCard(c.id, g); // the first judgement of the round is the evidence
      setSeen([...seen, c.id]);
      setCount({ ...count, [g]: count[g] + 1 });
    }
    setQueue(g === 'again' ? [...queue.slice(1), c] : queue.slice(1));
    setTurned(false);
  };
  const label = t('cards.left', { n: queue.length });
  return (
    <Card actions={<span className="text-sm text-sub">{label}</span>} title={t(`cards.kind.${c.kind}`)}>
      <ProgressBar value={cards.length - queue.length} max={cards.length} label={label} />
      <div
        className="flex min-h-56 flex-col items-center justify-center gap-4 py-6 text-center"
        data-testid="card"
        data-card={c.id}
      >
        <p className="text-xl font-semibold">
          <Say b={c.front} />
        </p>
        {turned && (
          <div
            className="flex w-full max-w-prose flex-col gap-2 border-t border-line pt-4 text-start"
            data-testid="card-back"
          >
            {c.tex && <MathTex tex={c.tex} display />}
            {c.back.map((b, i) => (
              <Txt key={i} b={b} as="div" />
            ))}
            {c.lesson && (
              <a href={lessonHref(c.lesson)} className={`${textLink} w-fit text-sm`}>
                {t('cards.lesson')}
              </a>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {turned ? (
          GRADES.map((g) => (
            <Btn key={g} onClick={() => grade(g)} data-testid={`grade-${g}`}>
              {t(`cards.grade.${g}`)}
            </Btn>
          ))
        ) : (
          <Btn variant="primary" onClick={() => setTurned(true)} data-testid="card-turn">
            {t('cards.turn')}
          </Btn>
        )}
      </div>
    </Card>
  );
}

function Decks({ x, cards }: { x: LearnIndex; cards: Flashcard[] }) {
  const t = useT();
  const w = useWords();
  const records = useCardRecords();
  const [domain, setDomain] = useState('');
  const [kind, setKind] = useState<DeckKind | ''>('');
  const [round, setRound] = useState<Flashcard[] | null>(null);
  const [now] = useState(() => Date.now());
  if (round) return <Round cards={round} onEnd={() => setRound(null)} />;
  if (!cards.length) return <EmptyState>{t('learn.nothing')}</EmptyState>;
  if (!records) return null;
  const chosen = cards.filter((c) => (!domain || c.domain === domain) && (!kind || c.kind === kind));
  const queue = cardQueue(
    chosen.map((c) => c.id),
    records,
    now,
  );
  const states = chosen.flatMap((c) => cardState(records.get(c.id) ?? []) ?? []);
  const next = Math.min(...states.map((s) => s.due));
  const facts: [string, number][] = [
    ['cards.total', chosen.length],
    ['cards.started', states.length],
    ['cards.today', queue.length],
  ];
  return (
    <Card>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <Field label={t('learn.domain')}>
            <Select value={domain} onChange={(e) => setDomain(e.target.value)} data-testid="cards-domain">
              <option value="">{t('learn.allDomains')}</option>
              {x.domains
                .filter((d) => cards.some((c) => c.domain === d.id))
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {w(d.title)}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label={t('cards.kind')}>
            <Select value={kind} onChange={(e) => setKind(e.target.value as DeckKind | '')} data-testid="cards-kind">
              <option value="">{t('cards.kind.all')}</option>
              {DECK_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`cards.kind.${k}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          {facts.map(([k, n]) => (
            <div key={k}>
              <dt className="text-xs text-sub">{t(k)}</dt>
              <dd className="text-xl font-semibold tabular-nums" data-testid={k}>
                {n}
              </dd>
            </div>
          ))}
        </dl>
        {queue.length > 0 ? (
          <Btn
            variant="primary"
            className="w-fit"
            data-testid="cards-start"
            onClick={() => setRound(queue.map((id) => chosen.find((c) => c.id === id)!))}
          >
            {t('cards.start', { n: queue.length })}
          </Btn>
        ) : (
          <p data-testid="cards-none">
            {Number.isFinite(next) ? t('cards.none', { d: fmtDay(t, next) }) : t('learn.nothing')}
          </p>
        )}
        <p className="text-sm text-sub">{t('cards.note')}</p>
      </div>
    </Card>
  );
}

export default function CardsPage() {
  const t = useT();
  const got = useLoaded('refs', () => Promise.all([loadIndex(), loadReferences()]).then(([x, r]) => ({ x, ...r })));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="cards" title={t('nav.cards')} actions={<ReadingSelect />} />
      <Show of={got}>
        {({ x, all, missing }) => (
          <>
            <MissingNote x={x} missing={missing} />
            <Decks x={x} cards={all.flatMap(cardsOf)} />
          </>
        )}
      </Show>
    </div>
  );
}
