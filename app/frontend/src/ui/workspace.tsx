// Algevia 3.0 Release B (D-63): small controls shared by Practice, Test and My Workspace — the confidence choice,
// "add to collection" and a note about an exercise. All of them write personal items only (never a score).
import { useEffect, useState } from 'react';
import { FolderPlus, NotebookPen } from 'lucide-react';
import type { Exercise } from '../core/types.ts';
import { currentDatasetVersion, mathRef } from '../learning/record.ts';
import { useItems, type PersonalItem } from '../learning/store.ts';
import { CONFIDENCES, type Confidence } from '../learning/types.ts';
import {
  addToCollection,
  COLLECTION_KIND,
  createCollection,
  MAX_NOTE,
  noteFor,
  saveNote,
  type Collection,
} from '../learning/workspace.ts';
import { Btn, useT } from './kit.tsx';

/** "How sure are you?" — optional; choosing the same value again clears it. */
export function ConfidencePicker({
  value,
  onChange,
  idPrefix,
}: {
  value: Confidence | undefined;
  onChange: (c: Confidence | undefined) => void;
  idPrefix: string;
}) {
  const t = useT();
  return (
    <div role="group" aria-label={t('conf.question')} className="flex flex-wrap items-center gap-1 text-xs">
      <span className="text-sub">{t('conf.question')}</span>
      {CONFIDENCES.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={value === c}
          id={`${idPrefix}-conf-${c}`}
          data-testid={`confidence-${c}`}
          onClick={() => onChange(value === c ? undefined : c)}
          className={`focus-ring rounded-full border px-2 py-0.5 ${value === c ? 'border-accent bg-accent text-accent-ink' : 'border-control bg-surface'}`}
        >
          {t(`conf.${c}`)}
        </button>
      ))}
    </div>
  );
}

/** Adds the exercise to an existing collection or to a new one. */
export function CollectionPicker({ ex }: { ex: Exercise }) {
  const t = useT();
  const cols = (useItems(COLLECTION_KIND) ?? []) as PersonalItem<Collection>[];
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const add = async (id: string | null) => {
    const ref = mathRef(ex, await currentDatasetVersion());
    if (id === null) {
      await createCollection(name || t('ws.collection.untitled'), [ref]);
      setMsg(t('ws.added'));
    } else setMsg((await addToCollection(id, ref)) ? t('ws.added') : t('ws.collection.full'));
    setOpen(false);
    setName('');
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-xs">
      <button
        type="button"
        className="focus-ring inline-flex items-center gap-1 rounded-full border border-control px-2 py-0.5"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          setMsg(null);
        }}
        data-testid="add-to-collection"
      >
        <FolderPlus size={12} aria-hidden /> {t('ws.addToCollection')}
      </button>
      {msg && (
        <span role="status" className="text-sub">
          {msg}
        </span>
      )}
      {open && (
        <span className="flex flex-wrap items-center gap-1" data-testid="collection-menu">
          {cols
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .map((c) => (
              <Btn key={c.id} variant="ghost" onClick={() => void add(c.id)}>
                {c.data.name} ({c.data.refs.length})
              </Btn>
            ))}
          <input
            className="focus-ring h-7 w-36 rounded-md border border-control bg-surface px-2"
            value={name}
            maxLength={80}
            placeholder={t('ws.collection.newName')}
            aria-label={t('ws.collection.newName')}
            onChange={(e) => setName(e.target.value)}
            data-testid="new-collection-name"
          />
          <Btn onClick={() => void add(null)} data-testid="new-collection">
            {t('ws.collection.create')}
          </Btn>
        </span>
      )}
    </span>
  );
}

/** A personal note about one exercise (saved when the owner presses Save). */
export function NoteButton({ ex }: { ex: Exercise }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [id, setId] = useState<string | undefined>();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void currentDatasetVersion().then(async (d) => {
      const n = await noteFor(mathRef(ex, d));
      if (alive && n) {
        setId(n.id);
        setText(n.data.text);
      }
    });
    return () => {
      alive = false;
    };
  }, [open, ex]);
  return (
    <span className="inline-flex flex-col gap-1 text-xs">
      <button
        type="button"
        className="focus-ring inline-flex items-center gap-1 self-start rounded-full border border-control px-2 py-0.5"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          setSaved(false);
        }}
        data-testid="note-toggle"
      >
        <NotebookPen size={12} aria-hidden /> {t('ws.note')}
      </button>
      {open && (
        <span className="flex flex-col gap-1">
          <textarea
            className="focus-ring min-h-20 w-full min-w-64 rounded-md border border-control bg-surface p-2 text-sm"
            value={text}
            maxLength={MAX_NOTE}
            aria-label={t('ws.note')}
            onChange={(e) => {
              setText(e.target.value);
              setSaved(false);
            }}
            data-testid="note-text"
          />
          <span className="flex items-center gap-2">
            <Btn
              onClick={() =>
                void currentDatasetVersion().then(async (d) => {
                  setId(await saveNote({ title: ex.id, text, ref: mathRef(ex, d) }, id));
                  setSaved(true);
                })
              }
              data-testid="note-save"
            >
              {t('ws.save')}
            </Btn>
            {saved && (
              <span role="status" className="text-sub">
                {t('ws.saved')}
              </span>
            )}
          </span>
        </span>
      )}
    </span>
  );
}
