// AUD-017: the lint and format configurations actually check the app's code — a configuration that ignored everything,
// or found nothing, would let CI pass silently.
import { resolve, join } from 'node:path';
import { ESLint } from 'eslint';
import * as prettier from 'prettier';
import { describe, expect, it } from 'vitest';

const FRONT = resolve(import.meta.dirname, '../..');

describe('AUD-017 ESLint configuration', () => {
  const eslint = new ESLint({ cwd: FRONT });
  const lint = async (code: string, file: string) =>
    (await eslint.lintText(code, { filePath: join(FRONT, file) }))[0].messages.map((m) => m.ruleId);

  it('reports the errors it is there for', async () => {
    const component = [
      "import { useState } from 'react';",
      'export function Probe({ on }: { on: boolean }) {',
      '  if (on) {',
      '    const [n] = useState(0);',
      '    return n;',
      '  }',
      '  const unused = 1;',
      '  const data: any = null;',
      '  return data;',
      '}',
    ].join('\n');
    const rules = await lint(component, 'src/ui/Probe.tsx');
    expect(rules).toContain('react-hooks/rules-of-hooks');
    expect(rules).toContain('@typescript-eslint/no-unused-vars');
    expect(rules).toContain('@typescript-eslint/no-explicit-any');
    expect(await lint('let x = 1;\nexport default x;\n', 'scripts/probe.ts')).toContain('prefer-const');
  });

  it('checks the source, tests, scripts and service worker, not the published data or the build', async () => {
    for (const f of [
      'src/App.tsx',
      'src/engines/math/registry.ts',
      'tests/unit/app.test.ts',
      'scripts/build-corpus.ts',
      'public/sw.js',
      'vite.config.ts',
    ])
      expect(await eslint.isPathIgnored(join(FRONT, f)), f).toBe(false);
    for (const f of ['public/data/manifest.json', 'dist/sw.js'])
      expect(await eslint.isPathIgnored(join(FRONT, f)), f).toBe(true);
  });
});

describe('AUD-017 Prettier configuration', () => {
  it('uses the project style and flags code that does not follow it', async () => {
    const options = await prettier.resolveConfig(join(FRONT, 'src/App.tsx'));
    expect(options).toMatchObject({ singleQuote: true, printWidth: 120 });
    const opts = { ...options, filepath: join(FRONT, 'src/probe.ts') };
    expect(await prettier.check('const a = "x"\n', opts)).toBe(false);
    expect(await prettier.check("const a = 'x';\n", opts)).toBe(true);
  });

  it('checks the source and schemas, not the published data', async () => {
    const ignorePath = join(FRONT, '.prettierignore');
    const ignored = async (f: string) => (await prettier.getFileInfo(join(FRONT, f), { ignorePath })).ignored;
    for (const f of ['src/App.tsx', 'public/sw.js', 'schemas/exercise.schema.json', 'scripts/validate-data.ts'])
      expect(await ignored(f), f).toBe(false);
    for (const f of ['public/data/manifest.json', 'package-lock.json', 'tests/fixtures/hang/blocking.fixture.ts'])
      expect(await ignored(f), f).toBe(true);
  });
});
