import { describe, expect, it } from 'vitest';
import { isExactHttpsOrigin, isLoopbackOrigin, readConfig, MAX_CLOCK_SKEW_MS, MAX_MUTATIONS } from '../src/config.ts';
import { ApiError } from '../src/http.ts';
import {
  ENABLED_ENTITIES,
  classifyChangedAt,
  validateChangesQuery,
  validateExerciseRef,
  validatePushRequest,
} from '../src/validate.ts';

const ULID_A = '01JF5N7M3H8Q2R4T6V8X0Z2B4D';
const DEVICE = '01JF0000000000000000000000';

/** Synthetic reference shaped like a published exercise (values are test data). */
const corpusRef = () => ({
  kind: 'corpus',
  exercise_id: 'C01-A-L1-000001',
  fingerprint: '75b1d7f0ff806e78',
  generator_version: 'C01-A@2.1.0',
  dataset_version: '2.1.0',
  category: 'C01-A',
  difficulty: 1,
});

function errorOf(fn: () => unknown): ApiError {
  try {
    fn();
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error('expected an ApiError');
}

describe('configuration fails closed', () => {
  it('accepts only an exact https origin', () => {
    expect(isExactHttpsOrigin('https://hussamaltalhi.github.io')).toBe(true);
    for (const bad of [
      'http://hussamaltalhi.github.io',
      'https://hussamaltalhi.github.io/',
      'https://hussamaltalhi.github.io/Algevia/',
      'https://*.github.io',
      '*',
      'https://user@example.test',
      'https://HUSSAMALTALHI.github.io',
      '',
    ])
      expect(isExactHttpsOrigin(bad), bad).toBe(false);
  });
  it('rejects unknown modes and invalid origins', () => {
    expect(readConfig({ CLOUD_MODE: 'off', APP_ORIGIN: 'https://example.test' })).toEqual({
      mode: 'off',
      appOrigin: 'https://example.test',
      auth: null,
    });
    // CL-003: cloud on without the sign-in settings fails closed
    expect(readConfig({ CLOUD_MODE: 'on', APP_ORIGIN: 'https://example.test' })).toBeNull();
    expect(readConfig({ CLOUD_MODE: 'ON', APP_ORIGIN: 'https://example.test' })).toBeNull();
    expect(readConfig({ CLOUD_MODE: 'on', APP_ORIGIN: '*' })).toBeNull();
    expect(readConfig({})).toBeNull();
  });
});

describe('exercise references', () => {
  it('accepts corpus and generated references', () => {
    expect(validateExerciseRef(corpusRef(), 'x').exercise_id).toBe('C01-A-L1-000001');
    const gen = {
      ...corpusRef(),
      kind: 'generated',
      dataset_version: undefined,
      seed: 'seed-42',
      exercise_id: 'GC04-L3-ABCDEF0123',
    };
    expect(validateExerciseRef(gen, 'x').seed).toBe('seed-42');
  });
  it('requires the version key of each kind and rejects unknown fields', () => {
    expect(errorOf(() => validateExerciseRef({ ...corpusRef(), dataset_version: null }, 'x')).message).toBe(
      'x.dataset_version: required for corpus',
    );
    expect(errorOf(() => validateExerciseRef({ ...corpusRef(), kind: 'generated' }, 'x')).message).toBe(
      'x.seed: required for generated',
    );
    expect(errorOf(() => validateExerciseRef({ ...corpusRef(), extra: 1 }, 'x')).message).toBe(
      'x.extra: unknown field',
    );
  });
  it('bounds every field', () => {
    const cases: [string, unknown][] = [
      ['exercise_id', 'c01-a-l1-000001'],
      ['exercise_id', 'A'.repeat(61)],
      ['fingerprint', 'XYZ'],
      ['generator_version', "C01'; DROP TABLE meta;--"],
      ['dataset_version', '2.1'],
      ['category', 'c01'],
      ['difficulty', 6],
      ['difficulty', 1.5],
      ['difficulty', '1'],
    ];
    for (const [field, value] of cases) {
      const e = errorOf(() => validateExerciseRef({ ...corpusRef(), [field]: value }, 'r'));
      expect(e.code).toBe('invalid_request');
      expect(e.message.startsWith(`r.${field}:`), `${field}=${String(value)}`).toBe(true);
      expect(e.message).not.toContain(String(value)); // never echoes the submitted value
    }
  });
});

describe('push requests', () => {
  const mutation = (over: Record<string, unknown> = {}) => ({
    id: ULID_A,
    entity: 'favorite',
    op: 'upsert',
    changed_at: 1765270000000,
    data: { exercise: corpusRef() },
    ...over,
  });
  const body = (mutations: unknown[]) => ({ device_id: DEVICE, epoch: 1, mutations });

  it('enables favourites and preferences (CL-004), learning sessions (D-62), personal items (D-63), learning items and unfinished puzzles (D-89); every other entity is refused', () => {
    expect([...ENABLED_ENTITIES].sort()).toEqual([
      'favorite',
      'learning_item',
      'personal_item',
      'practice_session',
      'preference',
      'puzzle_snapshot',
    ]);
    expect(validatePushRequest(body([mutation()])).mutations).toHaveLength(1);
    for (const entity of ['attempt', 'review_flag', 'note', 'collection', 'collection_item', 'goal'])
      expect(errorOf(() => validatePushRequest(body([mutation({ entity })]))).message).toBe(
        'mutations[0].entity: not enabled on this server',
      );
  });
  it('validates the envelope strictly', () => {
    expect(errorOf(() => validatePushRequest(null)).message).toBe('body: must be an object');
    expect(errorOf(() => validatePushRequest([])).message).toBe('body: must be an object');
    expect(errorOf(() => validatePushRequest({ ...body([mutation()]), admin: true })).message).toBe(
      'body.admin: unknown field',
    );
    expect(errorOf(() => validatePushRequest({ ...body([mutation()]), device_id: 'x' })).message).toBe(
      'device_id: invalid format',
    );
    expect(errorOf(() => validatePushRequest({ ...body([mutation()]), epoch: -1 })).message).toBe(
      `epoch: must be between 0 and ${Number.MAX_SAFE_INTEGER}`,
    );
    expect(validatePushRequest({ ...body([mutation()]), epoch: 0 }).epoch).toBe(0); // first contact
    expect(errorOf(() => validatePushRequest(body([]))).message).toBe('mutations: must not be empty');
    expect(errorOf(() => validatePushRequest(JSON.parse('{"__proto__":{"x":1},"device_id":"a"}'))).code).toBe(
      'invalid_request',
    );
  });
  it('limits a push to MAX_MUTATIONS (50, D-59) with 413', () => {
    expect(MAX_MUTATIONS).toBe(50);
    const C = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    const id = (i: number) => ULID_A.slice(0, 24) + C[i >> 5]! + C[i & 31]!;
    const full = Array.from({ length: MAX_MUTATIONS }, (_, i) => mutation({ id: id(i) }));
    expect(validatePushRequest(body(full)).mutations).toHaveLength(50);
    const many = Array.from({ length: MAX_MUTATIONS + 1 }, () => mutation());
    const e = errorOf(() => validatePushRequest(body(many)));
    expect(e.code).toBe('payload_too_large');
  });
  it('checks each mutation before the enabled-entity rule', () => {
    expect(errorOf(() => validatePushRequest(body([mutation({ entity: 'users' })]))).message).toBe(
      'mutations[0].entity: unknown value',
    );
    expect(errorOf(() => validatePushRequest(body([mutation({ id: 'not-a-ulid' })]))).message).toBe(
      'mutations[0].id: invalid format',
    );
    expect(errorOf(() => validatePushRequest(body([mutation(), mutation({ id: ULID_A })]))).message).toBe(
      'mutations[1].id: duplicate in this request',
    );
    expect(errorOf(() => validatePushRequest(body([mutation({ base_rev: 3 })]))).message).toBe(
      'mutations[0].base_rev: not for this entity',
    );
    for (const entity of ['puzzle_snapshot', 'learning_item']) {
      expect(errorOf(() => validatePushRequest(body([mutation({ entity })]))).message).toBe(
        'mutations[0].base_rev: required',
      );
      expect(errorOf(() => validatePushRequest(body([mutation({ entity, base_rev: '3' })]))).message).toBe(
        'mutations[0].base_rev: must be an integer',
      );
      const based = validatePushRequest(body([mutation({ entity, base_rev: 3 })]));
      expect(based.mutations[0]).toMatchObject({ entity, base_rev: 3 });
    }
    expect(errorOf(() => validatePushRequest(body([mutation({ changed_at: -1 })]))).message).toMatch(
      /^mutations\[0\]\.changed_at: must be between/,
    );
    expect(errorOf(() => validatePushRequest(body([mutation({ data: [] })]))).message).toBe(
      'mutations[0].data: must be an object',
    );
  });
});

describe('change-feed query', () => {
  const q = (s: string) => validateChangesQuery(new URLSearchParams(s));
  it('defaults and bounds the page size', () => {
    const none = new Set();
    expect(q('since=0')).toEqual({ since: 0, limit: 200, snapshot: false, with: none });
    expect(q('since=41&limit=500')).toEqual({ since: 41, limit: 500, snapshot: false, with: none });
    expect(q('since=41&snapshot=1')).toEqual({ since: 41, limit: 200, snapshot: true, with: none });
    expect(errorOf(() => q('since=0&snapshot=0')).message).toBe('snapshot: must be 1');
    expect(errorOf(() => q('since=0&limit=501')).message).toBe('limit: must be between 1 and 500');
    expect(errorOf(() => q('since=0&limit=0')).message).toBe('limit: must be between 1 and 500');
  });
  it('takes the entities that a device asks for by name, each once (D-89)', () => {
    expect(q('since=0&with=puzzle_snapshot').with).toEqual(new Set(['puzzle_snapshot']));
    expect(q('since=0&with=learning_item,puzzle_snapshot').with).toEqual(new Set(['learning_item', 'puzzle_snapshot']));
    for (const w of ['', 'favorite', 'learning_item,', 'learning_item,learning_item', 'learning_item puzzle_snapshot'])
      expect(errorOf(() => q(`since=0&with=${encodeURIComponent(w)}`)).message, w).toBe(
        'with: unknown or repeated entity',
      );
  });
  it('rejects missing, negative, non-integer, repeated or unknown parameters', () => {
    expect(errorOf(() => q('')).message).toBe('since: required');
    expect(errorOf(() => q('since=-1')).message).toBe('since: must be a non-negative integer');
    expect(errorOf(() => q('since=1.5')).message).toBe('since: must be a non-negative integer');
    expect(errorOf(() => q('since=1%20OR%201=1')).message).toBe('since: must be a non-negative integer');
    expect(errorOf(() => q('since=1&since=2')).message).toBe('query: repeated parameter');
    expect(errorOf(() => q('since=1&table=meta')).message).toBe('table: unknown parameter');
  });
});

describe('server time rules', () => {
  const now = 1_765_270_000_000;
  it('rejects the future beyond the allowed skew and anything older than the tombstone horizon', () => {
    expect(classifyChangedAt(now + MAX_CLOCK_SKEW_MS, now, 0)).toBe('ok');
    expect(classifyChangedAt(now + MAX_CLOCK_SKEW_MS + 1, now, 0)).toBe('future');
    expect(classifyChangedAt(1, now, 0)).toBe('ok'); // nothing pruned yet
    expect(classifyChangedAt(now - 1, now, now)).toBe('too_old');
    expect(classifyChangedAt(now, now, now)).toBe('ok');
  });
});

describe('quota exhaustion and database failures (CL-005)', () => {
  it('a D1 daily-limit error is a 503 with Retry-After until 00:00 UTC; other D1 errors a short 503; the rest a 500', async () => {
    const { unexpected } = await import('../src/index.ts');
    const now = Date.UTC(2026, 11, 9, 22, 30, 0); // 22:30 UTC → 1 h 30 min to the reset
    for (const message of [
      "D1_ERROR: Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue.",
      "Your account has exceeded D1's free tier daily row write limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue.",
    ]) {
      const e = unexpected(new Error(message), now);
      expect(e.code).toBe('unavailable');
      expect(e.message).toBe('daily database limit reached'); // the provider's text (and its upgrade advice) is not echoed
      expect(e.headers['Retry-After']).toBe(String(90 * 60));
    }
    const late = unexpected(
      new Error("exceeded D1's free tier daily row read limit"),
      Date.UTC(2026, 11, 9, 23, 59, 50),
    );
    expect(late.headers['Retry-After']).toBe('60'); // never less than a minute
    expect(unexpected(new Error('D1_ERROR: database is overloaded')).headers['Retry-After']).toBe('60');
    expect(unexpected(new Error('boom')).code).toBe('internal_error');
    expect(unexpected('not an error').code).toBe('internal_error');
  });
});

describe('staging with a local build (loopback app origin, CL-005)', () => {
  it('accepts only http://127.0.0.1:<port> or http://localhost:<port> as a non-https app origin', () => {
    for (const ok of ['http://127.0.0.1:4174', 'http://localhost:4174', 'http://127.0.0.1:65535'])
      expect(isLoopbackOrigin(ok), ok).toBe(true);
    for (const bad of [
      'http://127.0.0.1',
      'http://127.0.0.1:4174/',
      'http://127.0.0.1:99999',
      'http://10.0.0.1:4174',
      'http://localhost.evil.test:4174',
      'http://127.0.0.1.evil.test:4174',
      'http://hussamaltalhi.github.io',
      'https://127.0.0.1:4174',
    ])
      expect(isLoopbackOrigin(bad), bad).toBe(false);
    expect(readConfig({ CLOUD_MODE: 'off', APP_ORIGIN: 'http://127.0.0.1:4174' })?.appOrigin).toBe(
      'http://127.0.0.1:4174',
    );
    expect(readConfig({ CLOUD_MODE: 'off', APP_ORIGIN: 'http://example.test' })).toBeNull();
  });
});
