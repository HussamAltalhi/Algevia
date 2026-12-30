// AUD-024 / AUD-025: every text the interface shows comes from the bilingual resource file, every resource is used,
// import errors carry a code the interface translates, and "reset to defaults" keeps the interface language.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ImportError, importBatch } from '../../src/data/io.ts';
import { STRINGS } from '../../src/i18n/strings.ts';
import { turned } from '../../scripts/learn/model.ts';
import { DEFAULTS, getSettings, resetSettings, setSettings } from '../../src/settings/store.ts';

const FRONT = resolve(import.meta.dirname, '../..');
const SRC = join(FRONT, 'src');
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const rel = (f: string) => relative(FRONT, f).split(sep).join('/');

describe('AUD-024 bilingual interface text', () => {
  // Names that read the same in both interfaces: the endonym in language menus, file-format and product names, units,
  // and the English typography preview sample.
  const SAME_IN_BOTH = new Set([
    'English',
    'Markdown',
    'LaTeX',
    'JSON',
    'CSV',
    'PDF',
    'px',
    'Python',
    'print(7)',
    'The determinant',
    '— and',
    'det(A) != 0',
    'head', // names in a drawn program structure (linked list), the same as in the lessons' code
    'null',
  ]);
  const ATTRS = new Set(['label', 'title', 'placeholder', 'aria-label', 'alt']);

  it('no literal user-visible text in the interface code', () => {
    const found: string[] = [];
    for (const file of walk(SRC).filter((f) => f.endsWith('.tsx'))) {
      const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const at = (n: ts.Node) => `${rel(file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
      const visit = (n: ts.Node) => {
        if (ts.isJsxText(n) && /[A-Za-z]{2,}/.test(n.text) && !SAME_IN_BOTH.has(n.text.trim()))
          found.push(`${at(n)} text "${n.text.trim()}"`);
        if (
          ts.isJsxAttribute(n) &&
          ATTRS.has(n.name.getText()) &&
          n.initializer &&
          ts.isStringLiteral(n.initializer) &&
          /[A-Za-z]{2,}/.test(n.initializer.text)
        )
          found.push(`${at(n)} ${n.name.getText()}="${n.initializer.text}"`);
        // messages shown in the page: setNotice('…'), setMsg(`…`), a literal branch of a conditional
        if (ts.isCallExpression(n) && /^set(Notice|Msg|Err)$/.test(n.expression.getText()))
          for (const a of n.arguments) {
            const lits = ts.isConditionalExpression(a) ? [a.whenTrue, a.whenFalse] : [a];
            for (const l of lits)
              if ((ts.isStringLiteral(l) || ts.isNoSubstitutionTemplateLiteral(l)) && /[A-Za-z]{2,}/.test(l.text))
                found.push(`${at(n)} message "${l.text}"`);
          }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(found).toEqual([]);
  });

  it('numbers and formulas inside an Arabic text run from the left', () => {
    const found: string[] = [];
    for (const file of walk(SRC).filter((f) => /\.tsx?$/.test(f))) {
      const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, kind);
      const visit = (n: ts.Node) => {
        const text = ts.isStringLiteralLike(n)
          ? n.text
          : ts.isTemplateExpression(n)
            ? n.head.text + n.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join('')
            : '';
        if (/[\u0600-\u06FF]/.test(text)) {
          // what is isolated, marked, a formula or code has its own direction; every value inserted may be a number
          let i = 10;
          const plain = text
            .replace(/\u2066[^\u2069]*\u2069|\u200E[^\u200E]*\u200E|\$[^$]*\$|`[^`]*`/g, ' ')
            .replace(/\{\w+\}/g, () => String(++i));
          const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
          found.push(...turned(plain).map((x) => `${rel(file)}:${line} "${x}" in ${text}`));
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(found).toEqual([]);
  });

  it('every translation key is used', () => {
    const code = walk(SRC)
      .filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('strings.ts'))
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    // keys built from a template, e.g. t(`step.${k}`): the literal part before the placeholder
    const prefixes = [...new Set([...code.matchAll(/`([a-zA-Z0-9_.]+\.)\$\{/g)].map((m) => m[1]))];
    const used = (k: string) =>
      [`'${k}'`, `"${k}"`, '`' + k + '`'].some((q) => code.includes(q)) || prefixes.some((p) => k.startsWith(p));
    expect(Object.keys(STRINGS.en).filter((k) => !used(k))).toEqual([]);
  });

  it('batch import errors carry a code with a message in both languages', () => {
    const cases: [string, string][] = [
      ['not json', 'format'],
      [JSON.stringify({ format: 'algevia-batch', schemaVersion: '9.9', exercises: [] }), 'schemaVersion'],
      [JSON.stringify({ format: 'algevia-batch', schemaVersion: '2.0', exercises: {} }), 'exercises'],
      [JSON.stringify({ format: 'algevia-batch', schemaVersion: '2.0', exercises: [{ id: 1 }] }), 'invalidRecord'],
    ];
    for (const [text, code] of cases) {
      let err: unknown;
      try {
        importBatch(text);
      } catch (e) {
        err = e;
      }
      expect(err, code).toBeInstanceOf(ImportError);
      expect((err as ImportError).code).toBe(code);
      for (const lang of ['en', 'ar'] as const)
        expect((STRINGS[lang] as Record<string, string>)[`import.error.${code}`], `${lang} ${code}`).toBeTruthy();
    }
  });
});

describe('AUD-025 reset to defaults', () => {
  it('resets every setting but the interface language', () => {
    setSettings({ language: 'en', theme: 'dark', density: 'compact' });
    resetSettings();
    expect(getSettings()).toEqual({ ...DEFAULTS, language: 'en' });
    setSettings({ language: 'ar' });
    resetSettings();
    expect(getSettings().language).toBe('ar');
  });
});
