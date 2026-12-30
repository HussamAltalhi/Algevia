// The notes that refer to this lesson, path, concept, formula, laboratory or tool (Algevia 4.0 Release Z, G02): a button with
// their number; the notebook itself is loaded when it is opened.
import '../../i18n/notes.strings.ts';
import { Suspense, useState } from 'react';
import { NotebookPen } from 'lucide-react';
import { plainText } from '../../learn/inline.ts';
import type { ContentRef } from '../../learn/refs.ts';
import { linksOf, thingKey, useNotes } from '../../learning/notes.ts';
import { IconBtn, useT } from '../kit.tsx';
import { Dialog } from '../overlay.tsx';
import { Loading } from '../parts.tsx';
import { later } from '../later.ts';

const NotesAbout = later(() => import('../notebook.tsx'));

export function ContentNotes({ of }: { of: ContentRef }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const n = (useNotes() ?? []).filter((i) => linksOf(i.data).some((l) => thingKey(l) === thingKey(of))).length;
  const label = t('note.about', { name: plainText(of.title[t.lang]) });
  return (
    <>
      <IconBtn
        label={n ? `${label} (${n})` : label}
        onClick={() => setOpen(true)}
        className={n ? '!w-auto gap-1 px-1.5 text-accent' : ''}
        data-testid="content-notes"
      >
        <NotebookPen size={16} aria-hidden />
        {n > 0 && <span className="text-xs tabular-nums">{n}</span>}
      </IconBtn>
      <Dialog open={open} onClose={() => setOpen(false)} title={label} testId="content-notes-dialog">
        <Suspense fallback={<Loading />}>
          <NotesAbout link={of} />
        </Suspense>
      </Dialog>
    </>
  );
}
