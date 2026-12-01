import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { STRINGS } from '../../src/i18n/strings.ts';
import { DEFAULTS, sanitizeSettings } from '../../src/settings/store.ts';
import { FONTS } from '../../src/typography/fonts.ts';
import { exportBatch, formatExercises, importBatch, safeParse } from '../../src/data/io.ts';
import { generateBatch } from '../../src/engines/math/registry.ts';

describe('localization', () => {
  it('Arabic and English resources have identical keys and no empty values', () => {
    const ar = Object.keys(STRINGS.ar).sort();
    const en = Object.keys(STRINGS.en).sort();
    expect(ar).toEqual(en);
    for (const l of ['ar', 'en'] as const)
      for (const [k, v] of Object.entries(STRINGS[l])) expect(v.trim(), `${l}:${k}`).not.toBe('');
  });
  it('every solution step key used by the engines is translated', () => {
    const keys = new Set<string>();
    for (const id of [
      'C01-A',
      'C01-B',
      'C02',
      'C03',
      'C04',
      'C05',
      'C06',
      'C07',
      'C08',
      'C09',
      'C10',
      'C11',
      'C12',
      'C13',
      'C14',
    ])
      for (const L of [1, 2, 3, 4, 5] as const) {
        const r = generateBatch({ categoryId: id, difficulty: L, quantity: 6, seed: 'i18n' });
        r.exercises.forEach((e) => {
          e.solutionSteps.forEach((s) => keys.add(`step.${s.k}`));
          keys.add(e.question.instructionKey);
        });
      }
    for (const k of keys) expect(Object.keys(STRINGS.en), k).toContain(k);
  });
});

describe('settings (LocalStorage) recovery and independence', () => {
  it('corrupted or hostile input falls back to safe defaults', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULTS);
    expect(sanitizeSettings('garbage')).toEqual(DEFAULTS);
    const s = sanitizeSettings({
      language: 'fr',
      theme: 'neon',
      uiScale: 9999,
      arabic: { family: 'inter', size: -3 },
      code: { family: 'aref-ruqaa' },
    });
    expect(s.language).toBe(DEFAULTS.language);
    expect(s.uiScale).toBe(DEFAULTS.uiScale);
    expect(s.arabic.family).toBe(DEFAULTS.arabic.family); // a Latin font cannot be the Arabic font
    expect(s.code.family).toBe(DEFAULTS.code.family);
  });
  it('Arabic, English and code font settings are independent', () => {
    const s = sanitizeSettings({ ...DEFAULTS, arabic: { ...DEFAULTS.arabic, family: 'aref-ruqaa' } });
    expect(s.arabic.family).toBe('aref-ruqaa');
    expect(s.english.family).toBe(DEFAULTS.english.family);
    expect(s.code.family).toBe(DEFAULTS.code.family);
  });
  it('weights are restricted to those supported by the font', () => {
    const s = sanitizeSettings({ arabic: { family: 'aref-ruqaa', weight: 800 } });
    expect([400, 700]).toContain(s.arabic.weight);
    const b = sanitizeSettings({ arabic: { family: 'baloo-bhaijaan-2', weight: 800 } });
    expect(b.arabic.weight).toBe(800);
  });
});

describe('fonts', () => {
  it('the three required Arabic fonts are registered and marked required', () => {
    for (const id of ['aref-ruqaa', 'aref-ruqaa-ink', 'baloo-bhaijaan-2']) {
      const f = FONTS.find((x) => x.id === id)!;
      expect(f.required).toBe(true);
      expect(f.script).toBe('arabic');
    }
    expect(FONTS.find((x) => x.id === 'baloo-bhaijaan-2')!.weights).toEqual([400, 500, 600, 700, 800]);
  });
  it('font CSS is self-hosted from node_modules (no CDN URLs)', () => {
    for (const f of FONTS) {
      const pkgDir = join('node_modules', f.pkg);
      const css = readFileSync(join(pkgDir, `${f.script === 'arabic' ? 'arabic' : 'latin'}-400.css`), 'utf8');
      expect(css).not.toMatch(/https?:\/\//);
      expect(readFileSync(join(pkgDir, 'LICENSE'), 'utf8')).toMatch(/SIL OPEN FONT LICENSE|Open Font License/i);
    }
  });
});

describe('import/export safety', () => {
  const batch = generateBatch({ categoryId: 'C04', difficulty: 2, quantity: 3, seed: 'io' }).exercises;
  it('round-trips a batch', () => {
    expect(importBatch(exportBatch(batch)).map((e) => e.id)).toEqual(batch.map((e) => e.id));
  });
  it('rejects malformed JSON, wrong format, wrong schema and invalid records', () => {
    expect(() => importBatch('{oops')).toThrow();
    expect(() => importBatch(JSON.stringify({ format: 'x' }))).toThrow();
    expect(() => importBatch(JSON.stringify({ format: 'algevia-batch', schemaVersion: '9.9', exercises: [] }))).toThrow(
      /schemaVersion/,
    );
    expect(() =>
      importBatch(JSON.stringify({ format: 'algevia-batch', schemaVersion: '2.0', exercises: [{ id: 1 }] })),
    ).toThrow(/invalid/);
  });
  it('drops prototype-pollution keys', () => {
    const o = safeParse('{"__proto__": {"polluted": true}, "a": 1}') as Record<string, unknown>;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(o.a).toBe(1);
  });
  it('questions-only export never contains answers or solutions', () => {
    for (const fmt of ['plain', 'markdown', 'latex', 'json'] as const) {
      const out = formatExercises(batch, 'q', fmt, (k) => k);
      for (const e of batch) {
        expect(out).not.toContain(e.answer.latex);
        expect(out).not.toContain('step.');
      }
    }
  });
});

describe('published data integrity (file-based architecture)', () => {
  const root = 'public/data';
  const man = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
  it('root manifest totals 51,000 records', () => {
    expect(man.totals.count).toBe(51000);
    expect(man.categories.length).toBe(15);
  });
  it('every chunk matches its manifest checksum and count (sampled per category)', () => {
    for (const c of man.categories) {
      const cm = JSON.parse(readFileSync(join(root, c.manifest), 'utf8'));
      const dir = join(root, c.manifest.replace(/manifest\.json$/, ''));
      expect(cm.files.reduce((s: number, f: { count: number }) => s + f.count, 0)).toBe(cm.exerciseCount);
      for (const f of [cm.files[0], cm.files[cm.files.length - 1]]) {
        const buf = readFileSync(join(dir, f.path));
        expect(createHash('sha256').update(buf).digest('hex')).toBe(f.sha256);
        expect(JSON.parse(buf.toString()).exercises.length).toBe(f.count);
      }
      expect(cm.validation.sympy).toMatch(/^passed/);
    }
  });
  it('no database files or private material inside the public directory', () => {
    const walk = (d: string): string[] =>
      readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
    const files = walk('public');
    expect(files.filter((f) => /\.(sqlite3?|db|pdf|pem|key|env)$/i.test(f))).toEqual([]);
    expect(files.filter((f) => /library|legacy-9999|private/i.test(f))).toEqual([]);
  });
});
