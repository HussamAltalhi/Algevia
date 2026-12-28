import { useEffect, useState, useSyncExternalStore } from 'react';

const read = (name: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(name);
const subscribe = (f: () => void) => {
  addEventListener('hashchange', f);
  return () => removeEventListener('hashchange', f);
};
/** One value of the address, e.g. the lesson in #/learn?l=les-x; null when it is not there. */
export const useHashValue = (name: string): string | null => useSyncExternalStore(subscribe, () => read(name));

/** A choice the address can name (#/math?c=C07): `apply` runs when the page opens with it and when a link changes it. */
export function useHashChoice(name: string, apply: (value: string) => void) {
  const value = useSyncExternalStore(subscribe, () => read(name));
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (value === done) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is outside React
    setDone(value);
    if (value) apply(value);
  }, [value, done, apply]);
}
