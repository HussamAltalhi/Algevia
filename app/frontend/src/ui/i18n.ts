import { useMemo } from 'react';
import { useSettings } from '../settings/store.ts';
import { translate, type Lang } from '../i18n/strings.ts';

/** The direction of a name on its own (<bdi>): with a letter of the Arabic interface it runs from the right even when it begins
 *  with a Latin word ("SQL المتقدم", "C04 · …"); any other text decides by its first letter. */
export const dirOf = (lang: Lang, text: string): 'rtl' | 'auto' =>
  lang === 'ar' && /[\u0600-\u06FF]/.test(text) ? 'rtl' : 'auto';

export function useT() {
  const { language } = useSettings();
  return useMemo(() => {
    const t = (k: string, p?: Record<string, string | number>) => translate(language, k, p);
    return Object.assign(t, { lang: language as Lang });
  }, [language]);
}
