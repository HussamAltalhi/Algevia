// O-09 / CL-004: pure parts of the sync protocol (no IndexedDB, no network): ids, clocks, retry policy, response
// checks, preference groups and the favourite mapping. The storage and network paths are covered in a real browser
// against the real Worker on local D1 (tests/cloud/sync.spec.ts).
import { describe, expect, it } from 'vitest';
import {
  backoff,
  canonical,
  DISPLAY_KEYS,
  favFromRef,
  isChangesResponse,
  isPushResponse,
  LEARNING_KEYS,
  retryAfterMs,
  syncedKeys,
  type ExerciseRef,
} from '../../src/cloud/protocol.ts';
import { changeTime, ulid, ULID_RE } from '../../src/cloud/ulid.ts';
import { parseSession } from '../../src/cloud/local.ts';
import { isChange } from '../../src/cloud/protocol.ts';
import { DEFAULTS } from '../../src/settings/store.ts';

const corpus: ExerciseRef = {
  kind: 'corpus',
  exercise_id: 'C01-A-L1-000001',
  fingerprint: '75b1d7f0ff806e78',
  generator_version: 'C01-A@2.1.0',
  dataset_version: '2.1.0',
  seed: null,
  category: 'C01-A',
  difficulty: 1,
};
const generated: ExerciseRef = {
  ...corpus,
  kind: 'generated',
  exercise_id: 'G-C04-L2-ABCDEF1234',
  dataset_version: null,
  seed: 'seed-1',
  category: 'C04',
  difficulty: 2,
};

describe('ids and clocks', () => {
  it('ULIDs are valid, unique and sort in creation order, even within one millisecond', () => {
    const ids = Array.from({ length: 2000 }, () => ulid(1_765_270_000_000));
    for (const id of ids) expect(id).toMatch(ULID_RE);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ids);
    expect(ulid(1_765_270_000_001) > ids[ids.length - 1]!).toBe(true);
  });
  it('changed_at is strictly increasing within a tab, even if the wall clock repeats or goes back', () => {
    const a = changeTime(5_000);
    const b = changeTime(5_000);
    const c = changeTime(4_000);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });
});

describe('retry policy', () => {
  it('backs off 2 s × 2ⁿ with ±20 % jitter, capped at 15 minutes', () => {
    expect(backoff(0, 0.5)).toBe(2_000);
    expect(backoff(0, 0)).toBe(1_600);
    expect(backoff(0, 0.999)).toBeLessThanOrEqual(2_400);
    expect(backoff(3, 0.5)).toBe(16_000);
    expect(backoff(30, 0.999)).toBe(15 * 60_000);
    for (let n = 0; n < 40; n++) expect(backoff(n, Math.random())).toBeLessThanOrEqual(15 * 60_000);
  });
  it('honours Retry-After in seconds within 1 s … 1 h and ignores anything else', () => {
    expect(retryAfterMs('60')).toBe(60_000);
    expect(retryAfterMs('0')).toBe(1_000);
    expect(retryAfterMs('999999')).toBe(3_600_000);
    for (const bad of [null, '', 'soon', '-1', '1.5', 'Wed, 21 Oct 2026 07:28:00 GMT'])
      expect(retryAfterMs(bad)).toBeNull();
  });
});

describe('what syncs', () => {
  it('learning settings sync by default; display and the independent Arabic/English fonts only on opt-in', () => {
    expect(syncedKeys(false)).toEqual([...LEARNING_KEYS]);
    expect(syncedKeys(true)).toEqual([...LEARNING_KEYS, ...DISPLAY_KEYS]);
    expect(DISPLAY_KEYS).toContain('arabic');
    expect(DISPLAY_KEYS).toContain('english');
    // every synced key is a real top-level setting
    for (const k of syncedKeys(true)) expect(k in DEFAULTS).toBe(true);
  });
  it('compares settings canonically (key order does not matter)', () => {
    expect(canonical({ b: 1, a: { d: [1, 2], c: null } })).toBe(canonical({ a: { c: null, d: [1, 2] }, b: 1 }));
    expect(canonical({ a: 1 })).not.toBe(canonical({ a: 2 }));
  });
  it('maps server references back to the app’s favourites, keeping generated-exercise identity', () => {
    expect(favFromRef(corpus)).toEqual({ id: 'C01-A-L1-000001', category: 'C01-A', kind: 'math' });
    expect(favFromRef(generated)).toEqual({
      id: 'G-C04-L2-ABCDEF1234',
      category: 'C04',
      kind: 'math',
      seed: 'seed-1',
      difficulty: 2,
    });
  });
});

describe('server responses are checked before use', () => {
  const change = {
    rev: 3,
    entity: 'favorite',
    key: 'k',
    deleted: false,
    changed_at: 1,
    device_id: '01JF0000000000000000000AAA',
    data: { exercise: corpus },
  };
  it('accepts well-formed push results and change pages', () => {
    expect(
      isPushResponse({
        epoch: 1,
        results: [
          { id: 'a', status: 'applied', rev: 1 },
          { id: 'b', status: 'superseded', rev: 3, current: change },
          { id: 'c', status: 'rejected', reason: 'future' },
        ],
      }),
    ).toBe(true);
    expect(isChangesResponse({ epoch: 1, changes: [change], next: 3, more: false })).toBe(true);
  });
  it('refuses malformed ones (they stop the cycle instead of touching local data)', () => {
    expect(isPushResponse({ epoch: 1, results: [{ id: 'a', status: 'applied' }] })).toBe(false);
    expect(isPushResponse({ epoch: 1, results: [{ id: 'a', status: 'superseded', rev: 1 }] })).toBe(false);
    expect(isPushResponse({ epoch: 1, results: [{ id: 'a', status: 'deleted_everything', rev: 1 }] })).toBe(false);
    expect(isChangesResponse({ epoch: 1, changes: [{ ...change, entity: 'attempt' }], next: 3, more: false })).toBe(
      false,
    );
    expect(
      isChangesResponse({
        epoch: 1,
        changes: [{ ...change, data: { exercise: { ...corpus, exercise_id: '<script>' } } }],
        next: 3,
        more: false,
      }),
    ).toBe(false);
    expect(isChangesResponse({ epoch: 1, changes: [], next: -1, more: false })).toBe(false);
  });
});

describe('learning sessions on the wire (D-62)', () => {
  const id = ulid();
  const base = { rev: 3, changed_at: 1, deleted: false, device_id: ulid(), entity: 'practice_session', key: id };
  const doc = { id, updatedAt: 5, status: 'completed', items: [] };
  it('accepts a session change carrying the stored JSON, and a tombstone without data', () => {
    expect(isChange({ ...base, data: { session_json: JSON.stringify(doc) } })).toBe(true);
    expect(isChange({ ...base, deleted: true })).toBe(true);
  });
  it('refuses a session change with a bad key, no document or an oversized one', () => {
    expect(isChange({ ...base, key: 'x', data: { session_json: '{}' } })).toBe(false);
    expect(isChange({ ...base })).toBe(false);
    expect(isChange({ ...base, data: { session_json: 'x'.repeat(61 * 1024) } })).toBe(false);
  });
  it('parses only a document whose id matches the record key', () => {
    expect(parseSession(JSON.stringify(doc), id)).toEqual(doc);
    expect(parseSession(JSON.stringify(doc), ulid())).toBeNull();
    expect(parseSession('not json', id)).toBeNull();
    expect(parseSession('[1]', id)).toBeNull();
  });
});
