// D1 access. Prepared statements with bind() only; SQL text is constant (no identifier or value ever comes from a
// request); every read is bounded. exec() is not used here — only migrations run multi-statement SQL.

export interface Meta {
  rev: number;
  epoch: number;
  horizonRev: number;
  horizonTime: number;
}

const META_KEYS = { rev: 'rev', epoch: 'epoch', horizonRev: 'horizon_rev', horizonTime: 'horizon_time' } as const;

/** Reads the four server counters (at most 4 rows). Throws if the foundation migration is missing or damaged. */
export async function readMeta(db: D1Database): Promise<Meta> {
  const { results } = await db
    .prepare('SELECT key, value FROM meta WHERE key IN (?1, ?2, ?3, ?4) LIMIT 4')
    .bind(META_KEYS.rev, META_KEYS.epoch, META_KEYS.horizonRev, META_KEYS.horizonTime)
    .all<{ key: string; value: number }>();
  const map = new Map(results.map((r) => [r.key, r.value]));
  const get = (k: string): number => {
    const v = map.get(k);
    if (typeof v !== 'number' || !Number.isSafeInteger(v)) throw new Error(`meta.${k} missing or invalid`);
    return v;
  };
  return {
    rev: get(META_KEYS.rev),
    epoch: get(META_KEYS.epoch),
    horizonRev: get(META_KEYS.horizonRev),
    horizonTime: get(META_KEYS.horizonTime),
  };
}

/** Statement that allocates the next change number; used inside the same batch() as the write it stamps. */
export function nextRevStatement(db: D1Database): D1PreparedStatement {
  return db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'rev'");
}

/** SQL expression for meta.rev at this point of the batch (after nextRevStatement, or the push's single increment). */
export const CURRENT_REV_SQL = "(SELECT value FROM meta WHERE key = 'rev')";

/**
 * Restore procedure step (docs/cloud/OFFLINE_SYNC.md §7): a new epoch, and `rev` raised to at least `minRev` so no
 * device can see a change number it already passed. One batch = one transaction.
 */
export function afterRestoreStatements(db: D1Database, minRev: number): D1PreparedStatement[] {
  if (!Number.isSafeInteger(minRev) || minRev < 0) throw new Error('minRev must be a non-negative integer');
  return [
    db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'epoch'"),
    db.prepare("UPDATE meta SET value = max(value, ?1) WHERE key = 'rev'").bind(minRev),
  ];
}
