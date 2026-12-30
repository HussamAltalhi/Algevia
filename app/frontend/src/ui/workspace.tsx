// Algevia 3.0 Release B (D-63): small controls shared by Practice, Test and My Workspace — the confidence choice,
// "add to collection" and a note about an exercise. All of them write personal items only (never a score).
import { useEffect, useState } from 'react';
import { FolderPlus, NotebookPen } from 'lucide-react';
import type { Exercise } from '../core/types.ts';
import { currentDatasetVersion, mathRef } from '../learning/record.ts';
import { useItems, type PersonalItem } from '../learning/store.ts';
import { CONFIDENCES, type Confidence } from '../learning/types.ts';
import { addToCollection, COLLECTION_KIND, createCollection, type Collection } from '../learning/workspace.ts';
import { contentOf, MAX_NOTE, noteFor, saveEdited, saveNote, type NoteItem } from '../learning/notes.ts';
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
  /** the stored note shown here, and its content when it was read */
  const [note, setNote] = useState<{ id: string; title: string; base: string } | null>(null);
  const [state, setState] = useState<'read' | 'typed' | 'saving' | 'saved' | 'savedCopy' | 'notSaved'>('read');
  // what is typed and not saved is never replaced by what is stored
  const mine = state === 'typed' || state === 'saving' || state === 'notSaved';
  const show = (n: NoteItem | undefined) => {
    if (!n) return;
    setNote({ id: n.id, title: n.data.title, base: contentOf(n.data) });
    setText(n.data.text);
  };
  useEffect(() => {
    if (!open || mine) return;
    let alive = true;
    void currentDatasetVersion()
      .then((d) => noteFor(mathRef(ex, d)))
      .then((n) => alive && show(n));
    return () => {
      alive = false;
    };
  }, [open, mine, ex]);
  const save = async () => {
    setState('saving');
    try {
      const ref = mathRef(ex, await currentDatasetVersion());
      const { copy } = note
        ? await saveEdited({ title: note.title, text, ref }, note.id, note.base)
        : { copy: !(await saveNote({ title: ex.id, text, ref })) };
      show(await noteFor(ref));
      setState(copy ? 'savedCopy' : 'saved');
    } catch {
      setState('notSaved');
    }
  };
  return (
    <span className="inline-flex flex-col gap-1 text-xs">
      <button
        type="button"
        className="focus-ring inline-flex items-center gap-1 self-start rounded-full border border-control px-2 py-0.5"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          if (!mine) setState('read');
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
            readOnly={state === 'saving'}
            maxLength={MAX_NOTE}
            aria-label={t('ws.note')}
            onChange={(e) => {
              setText(e.target.value);
              setState('typed');
            }}
            data-testid="note-text"
          />
          <span className="flex items-center gap-2">
            <Btn onClick={() => void save()} disabled={state === 'saving'} data-testid="note-save">
              {t('ws.save')}
            </Btn>
            {(state === 'saved' || state === 'savedCopy' || state === 'notSaved') && (
              <span role="status" className={state === 'notSaved' ? 'text-danger' : 'text-sub'}>
                {t(`ws.${state}`)}
              </span>
            )}
          </span>
        </span>
      )}
    </span>
  );
}
