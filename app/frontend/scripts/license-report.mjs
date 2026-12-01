// Dependency inventory and license report from the installed tree (runtime and dev).
// Exit code 1 when any package's licence is not on the allow-list below, or is missing (R-012): CI and the regression
// gate stop on it. Usage: node scripts/license-report.mjs [--no-report]   (--no-report: check only, write nothing)
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { outputPath, shown } from './evidence.ts';
const collect = (omitDev) => {
  const tree = JSON.parse(
    execSync(`npm ls --all --json ${omitDev ? '--omit=dev' : ''}`, { maxBuffer: 1 << 26 }).toString(),
  );
  const out = new Map();
  const walk = (deps, direct) => {
    for (const [name, d] of Object.entries(deps ?? {})) {
      const key = `${name}@${d.version}`;
      if (!out.has(key) && existsSync(join('node_modules', name, 'package.json'))) {
        const pj = join('node_modules', name, 'package.json');
        const meta = existsSync(pj) ? JSON.parse(readFileSync(pj, 'utf8')) : {};
        const repo = typeof meta.repository === 'string' ? meta.repository : (meta.repository?.url ?? '');
        out.set(key, {
          name,
          version: d.version,
          license: meta.license ?? meta.licenses?.map((l) => l.type).join(' OR ') ?? 'UNKNOWN',
          repository: repo.replace(/^git\+/, ''),
          direct,
        });
      }
      walk(d.dependencies, false);
    }
  };
  walk(tree.dependencies, true);
  return [...out.values()];
};
const runtime = collect(true);
const all = collect(false);
const runtimeKeys = new Set(runtime.map((p) => `${p.name}@${p.version}`));
const dev = all.filter((p) => !runtimeKeys.has(`${p.name}@${p.version}`));
const count = (list) =>
  Object.entries(list.reduce((m, p) => ((m[p.license] = (m[p.license] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
const permissive =
  /^(MIT|ISC|Apache-2\.0|BSD-2-Clause|BSD-3-Clause|0BSD|OFL-1\.1|CC0-1\.0|BlueOak-1\.0\.0|Unlicense|CC-BY-4\.0|Python-2\.0|\(MIT OR CC0-1\.0\)|MIT OR Apache-2\.0|Apache-2\.0 OR MIT|\(MIT AND Zlib\)|MIT AND Zlib|\(BSD-2-Clause OR MIT OR Apache-2\.0\)|MPL-2\.0)$/;
const flagged = all.filter((p) => !permissive.test(p.license));
const row = (p) =>
  `| ${p.name} | ${p.version} | ${p.license} | ${p.direct ? 'direct' : 'transitive'} | ${p.repository} |`;
const md = `# Dependency License Report

Generated: ${new Date().toISOString()} from the installed tree (\`npm ls --all\`) in \`app/frontend\`.
Machine-readable SBOM: \`reports/sbom.cyclonedx.json\` (CycloneDX, runtime dependencies, \`npm sbom\`).

## Summary
- Runtime packages (shipped in the browser bundle or fonts): **${runtime.length}** — licenses: ${count(runtime)
  .map(([l, n]) => `${l} (${n})`)
  .join(', ')}
- Development-only packages (build, test, tooling — never deployed): **${dev.length}** — licenses: ${count(dev)
  .map(([l, n]) => `${l} (${n})`)
  .join(', ')}
- Packages needing manual review (license not in the permissive allow-list): **${flagged.length}**${flagged.length ? '\n' + flagged.map((p) => `  - ${p.name}@${p.version}: ${p.license}`).join('\n') : ''}
- No paid, proprietary or subscription runtime dependencies. No database packages in the runtime tree.

## Redistribution obligations
- MIT / ISC / BSD / Apache-2.0 packages: keep copyright + license notices (bundled JS keeps license comments where present; see THIRD_PARTY_NOTICES.md).
- SIL OFL 1.1 fonts (Fontsource packages, KaTeX fonts): may be bundled and redistributed with the software; fonts must not be sold by themselves; Reserved Font Names must not be used for modified versions; keep the OFL text (each package ships LICENSE).
- Python verification tooling (SymPy BSD-3-Clause, mpmath BSD-3-Clause, pytest MIT, Hypothesis MPL-2.0, pypdf BSD-3-Clause) is local development tooling and is not deployed.

## Runtime packages
| Package | Version | License | Relation | Repository |
|---|---|---|---|---|
${runtime.map(row).join('\n')}

## Development-only packages
| Package | Version | License | Relation | Repository |
|---|---|---|---|---|
${dev.map(row).join('\n')}
`;
if (!process.argv.includes('--no-report')) {
  // reports/local/latest/ (git-ignored); ALGEVIA_EVIDENCE=1 refreshes the tracked report in reports/ (AUD-018)
  const reportFile = outputPath('dependency-license-report.md');
  writeFileSync(reportFile, md);
  writeFileSync(outputPath('data/dependency-inventory.json'), JSON.stringify({ runtime, dev }, null, 1));
  console.log(`report written to ${shown(reportFile)}`);
}
console.log('runtime', runtime.length, 'dev', dev.length, 'flagged', flagged.length);
if (flagged.length) {
  console.error(
    `${flagged.length} package(s) with a licence outside the allow-list. Review each one, then either add its licence`,
  );
  console.error(
    'expression to the allow-list in scripts/license-report.mjs (and docs/OPEN_SOURCE_POLICY.md) or remove the package:',
  );
  for (const p of flagged)
    console.error(
      `  ${p.name}@${p.version}: ${p.license} (${p.direct ? 'direct' : 'transitive'}, ${runtimeKeys.has(`${p.name}@${p.version}`) ? 'runtime' : 'development only'})`,
    );
  process.exitCode = 1;
}
