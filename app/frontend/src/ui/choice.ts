import { useMemo, useState } from 'react';
import { putItem, type PersonalItem } from '../learning/store.ts';
import { clockNow } from '../learning/timer.ts';

/** A stored choice. What was just chosen stands until the store holds it, so that quick choices add up. */
export function useChoice<V, P extends PersonalItem[] | null>(
  prefs: P,
  id: string,
  read: (data: never) => V,
  write: (v: V) => unknown,
): [V | (P extends null ? null : never), (v: V) => void] {
  const [own, setOwn] = useState<{ at: number; v: V } | null>(null);
  const item = prefs?.find((i) => i.id === id);
  const stored = useMemo(() => read(item?.data as never), [read, item]);
  const waiting = own && (item?.updatedAt ?? 0) < own.at;
  const set = (v: V) => {
    // later than what it replaces, also when this device's clock is behind the one it came from
    const at = Math.max(clockNow(), (own?.at ?? 0) + 1, (item?.updatedAt ?? 0) + 1);
    setOwn({ at, v });
    void putItem({ id, kind: 'pref', updatedAt: at, data: write(v) });
  };
  return [(prefs && (waiting ? own.v : stored)) as V, set];
}
