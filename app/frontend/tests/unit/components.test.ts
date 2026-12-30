// Release AA (D-90): a component that is defined inside another one is a new component at every drawing. React takes the old one
// away, and the focus with it: from 3.1 on, an answer in words, fractions or sets could be typed only one key at a time. The
// tests put whole answers into the fields and did not notice, and the lint rule made for this does not see it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

/** Components that a source defines inside a function and uses as elements. */
function inner(source: string): string[] {
  const out: string[] = [];
  const isFunction = (n: ts.Node) => ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n);
  const read = (n: ts.Node, inside: boolean) => {
    const made = ts.isFunctionDeclaration(n)
      ? n.name
      : ts.isVariableDeclaration(n) &&
          n.initializer &&
          (isFunction(n.initializer) || ts.isCallExpression(n.initializer))
        ? n.name
        : undefined;
    if (inside && made && ts.isIdentifier(made) && /^[A-Z]/.test(made.text))
      if (new RegExp(`<${made.text}[\\s/>]`).test(source)) out.push(made.text);
    ts.forEachChild(n, (child) => read(child, inside || isFunction(n)));
  };
  read(ts.createSourceFile('x.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), false);
  return out;
}

it('every component stands on its own, outside the others', () => {
  const field = 'const Field = () => <input />;';
  expect(inner(`${field} function Form() { return <Field />; }`)).toEqual([]);
  expect(inner(`function Form() { ${field} return <Field />; }`)).toEqual(['Field']);
  expect(
    inner(`function Form() { ${field.replace('() => <input />', 'memo(() => <input />)')} return <Field />; }`),
  ).toEqual(['Field']);
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
  expect(files.length).toBeGreaterThan(100);
  expect(files.flatMap((f) => inner(readFileSync(join('src', f), 'utf8')).map((name) => `${f}: ${name}`))).toEqual([]);
});
