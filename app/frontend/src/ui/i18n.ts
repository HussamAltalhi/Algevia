import { useMemo } from 'react';
import { useSettings } from '../settings/store.ts';
import { translate, type Lang } from '../i18n/strings.ts';

export function useT() {
  const { language } = useSettings();
  return useMemo(() => {
    const t = (k: string, p?: Record<string, string | number>) => translate(language, k, p);
    return Object.assign(t, { lang: language as Lang });
  }, [language]);
}
