// The search dialog (Algevia 4.0 Release S H08, Release Z G01): Ctrl+K from everywhere. The query is not sent, not stored and
// not written into an address.
import { useT } from './i18n.ts';
import { Dialog } from './overlay.tsx';
import { SearchBox } from './SearchBox.tsx';
import { useSearchIndex } from './searchIndex.ts';

export default function SearchDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { items, missing } = useSearchIndex();
  return (
    <Dialog open onClose={onClose} title={t('search.open')} testId="search">
      <SearchBox items={items} missing={missing} onPick={onClose} onEscape={onClose} follow />
    </Dialog>
  );
}
