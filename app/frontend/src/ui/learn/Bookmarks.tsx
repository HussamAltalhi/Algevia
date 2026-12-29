// Algevia 4.0 Release Z (G03): the bookmarks on the page of favourites, by kind.
import { useBookmarks, type Bookmark } from '../../learn/bookmarks.ts';
import { REF_TYPES, refHref, refKey } from '../../learn/refs.ts';
import { Card, useT } from '../kit.tsx';
import { BookmarkButton } from './BookmarkButton.tsx';
import { Inline } from './content.tsx';
import { textLink } from './shared.tsx';

function Row({ b }: { b: Bookmark }) {
  const t = useT();
  const href = refHref(b);
  const name = <Inline s={b.title[t.lang]} />;
  return (
    <li className="flex items-center gap-2" data-testid="bookmark-row">
      <BookmarkButton of={b} />
      {href ? (
        <a href={href} className={textLink}>
          {name}
        </a>
      ) : (
        <span>{name}</span>
      )}
    </li>
  );
}
export function Bookmarks() {
  const t = useT();
  const all = useBookmarks();
  if (!all) return null;
  return (
    <Card title={t('bm.title')}>
      {all.size === 0 ? (
        <p className="text-sm text-sub">{t('bm.none')}</p>
      ) : (
        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="bookmarks">
          {REF_TYPES.map((type) => {
            const mine = [...all.values()].filter((b) => b.type === type);
            return (
              mine.length > 0 && (
                <section key={type} aria-labelledby={`bm-${type}`} data-type={type}>
                  <h3 id={`bm-${type}`} className="mb-1 text-sm font-semibold">
                    {t(`bm.type.${type}`)}
                  </h3>
                  <ul className="flex flex-col gap-1 text-sm">
                    {mine.map((b) => (
                      <Row key={refKey(b)} b={b} />
                    ))}
                  </ul>
                </section>
              )
            );
          })}
        </div>
      )}
    </Card>
  );
}
