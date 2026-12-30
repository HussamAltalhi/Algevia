// The domain of the Learning Center on screen. Only its page knows the domain of a lesson; the menu and the breadcrumbs mark
// the entry of that domain (nav.ts).
import { useLayoutEffect, useSyncExternalStore } from 'react';

let shown: string | null = null;
const listeners = new Set<() => void>();
const set = (domain: string | null) => {
  if (domain === shown) return;
  shown = domain;
  for (const f of listeners) f();
};
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export const useDomainOnScreen = (): string | null => useSyncExternalStore(subscribe, () => shown);
export function useShowDomain(domain: string | null) {
  useLayoutEffect(() => {
    set(domain);
    return () => set(null);
  }, [domain]);
}
