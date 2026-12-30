// The bookmark of a page or an entry (Algevia 4.0 Release Z, G03).
import '../../i18n/bookmarks.strings.ts';
import { Bookmark } from 'lucide-react';
import { setBookmark, useBookmarks } from '../../learn/bookmarks.ts';
import { plainText } from '../../learn/inline.ts';
import { refKey, type ContentRef } from '../../learn/refs.ts';
import { IconBtn, useT } from '../kit.tsx';
import { useShortcuts } from '../shortcuts.ts';

/** `page`: it belongs to the whole page, so the shortcut B sets it. */
export function BookmarkButton({ of, page = false }: { of: ContentRef; page?: boolean }) {
  const t = useT();
  const on = !!useBookmarks()?.has(refKey(of));
  const toggle = () => void setBookmark(of, !on);
  useShortcuts('reading', page ? { bookmark: toggle } : {});
  return (
    <IconBtn
      label={t('bm.mark', { name: plainText(of.title[t.lang]) })}
      aria-pressed={on}
      onClick={toggle}
      data-testid="bookmark"
      data-bookmark={refKey(of)}
      className={on ? '!text-accent' : ''}
    >
      <Bookmark size={16} aria-hidden fill={on ? 'currentColor' : 'none'} />
    </IconBtn>
  );
}
