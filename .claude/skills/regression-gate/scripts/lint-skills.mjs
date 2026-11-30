#!/usr/bin/env node
// Validates the project's Claude Code skills and GitHub workflow YAML. Read-only.
// Usage (from the repository root): node .claude/skills/regression-gate/scripts/lint-skills.mjs
// Checks per .claude/skills/<dir>/SKILL.md:
//   frontmatter on line 1, strict YAML parse, only known keys, name == folder (lowercase/digits/hyphens),
//   description present (<= 1024 chars; description + when_to_use <= 1536), boolean flags are booleans,
//   body under 500 lines, every referenced bundled file / repository path exists.
// Also strict-parses .github/workflows/*.yml and checks each declares top-level `permissions`.
// Exit code 0 = no errors (warnings allowed); 1 = errors.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const ROOT = resolve('.');
const require = createRequire(join(ROOT, 'app/frontend/package.json'));
let YAML;
try {
  YAML = require('yaml');
} catch {
  console.error('The "yaml" package was not found under app/frontend/node_modules — run `npm ci` in app/frontend first.');
  process.exit(2);
}

const KNOWN = new Set(['name', 'description', 'when_to_use', 'argument-hint', 'arguments', 'disable-model-invocation', 'user-invocable', 'allowed-tools', 'disallowed-tools', 'model', 'effort', 'context', 'agent', 'background', 'hooks', 'paths', 'shell', 'metadata', 'license', 'compatibility']);
const BOOL = ['disable-model-invocation', 'user-invocable', 'background'];
const errors = [];
const warnings = [];
const results = [];

const skillsDir = join(ROOT, '.claude/skills');
const dirs = existsSync(skillsDir) ? readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
if (!dirs.length) errors.push('no skills found under .claude/skills');

for (const dir of dirs) {
  const file = join(skillsDir, dir, 'SKILL.md');
  const err = (m) => errors.push(`${dir}: ${m}`);
  const warn = (m) => warnings.push(`${dir}: ${m}`);
  if (!existsSync(file)) {
    err('SKILL.md missing');
    continue;
  }
  const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!m) {
    err('frontmatter must start on line 1 and be closed by ---');
    continue;
  }
  let fm;
  try {
    fm = YAML.parse(m[1], { strict: true, uniqueKeys: true });
  } catch (e) {
    err(`frontmatter YAML: ${e.message.split('\n')[0]}`);
    continue;
  }
  if (!fm || typeof fm !== 'object') {
    err('frontmatter is empty');
    continue;
  }
  for (const k of Object.keys(fm)) if (!KNOWN.has(k)) err(`unknown frontmatter key "${k}"`);
  if (fm.name !== dir) err(`name "${fm.name}" must equal folder name "${dir}"`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(fm.name ?? ''))) err('name must be lowercase letters, digits and single hyphens');
  if (typeof fm.description !== 'string' || fm.description.trim().length < 40) err('description missing or too short (< 40 chars)');
  else if (fm.description.length > 1024) err(`description is ${fm.description.length} chars (> 1024)`);
  const listing = `${fm.description ?? ''} ${fm.when_to_use ?? ''}`.trim();
  if (listing.length > 1536) err(`description + when_to_use is ${listing.length} chars (> 1536, truncated in the listing)`);
  for (const b of BOOL) if (b in fm && typeof fm[b] !== 'boolean') err(`${b} must be true or false`);
  if (/[<>]/.test(fm.description ?? '')) warn('angle brackets in description render as entities');
  const body = m[2];
  const lines = body.split('\n').length;
  if (lines > 500) err(`body has ${lines} lines (> 500)`);
  // Bundled files referenced via ${CLAUDE_SKILL_DIR}/... or markdown links
  const missing = new Set();
  for (const [, p] of body.matchAll(/\$\{CLAUDE_SKILL_DIR\}\/([\w./-]+)/g)) if (!existsSync(join(skillsDir, dir, p))) missing.add(p);
  for (const [, p] of body.matchAll(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g)) if (!existsSync(join(skillsDir, dir, p)) && !existsSync(join(ROOT, p))) missing.add(p);
  // Repository paths in backticks (only concrete paths: no wildcards or placeholders)
  for (const [, p] of body.matchAll(/`((?:app|scripts|docs|tests|\.github|\.claude|reports)\/[\w./-]+)`/g)) {
    if (/[*<>{}]|\.\.\.|\/$/.test(p)) continue;
    if (!existsSync(join(ROOT, p))) missing.add(p);
  }
  for (const p of missing) err(`referenced path does not exist: ${p}`);
  results.push({ skill: dir, invocation: fm['disable-model-invocation'] ? 'user only (/' + dir + ')' : fm['user-invocable'] === false ? 'Claude only' : 'user (/' + dir + ') + automatic', descriptionChars: fm.description?.length ?? 0, bodyLines: lines });
}

// Workflows
const wfDir = join(ROOT, '.github/workflows');
for (const f of existsSync(wfDir) ? readdirSync(wfDir).filter((x) => /\.ya?ml$/.test(x)) : []) {
  try {
    const wf = YAML.parse(readFileSync(join(wfDir, f), 'utf8'), { strict: true, uniqueKeys: true });
    if (!wf.permissions) errors.push(`workflow ${f}: no top-level permissions (token would get default scopes)`);
    if (wf.on && typeof wf.on === 'object' && 'pull_request_target' in wf.on) warnings.push(`workflow ${f}: pull_request_target runs with secrets on untrusted code — review carefully`);
    results.push({ workflow: f, jobs: Object.keys(wf.jobs ?? {}).join(', ') });
  } catch (e) {
    errors.push(`workflow ${f}: YAML ${e.message.split('\n')[0]}`);
  }
}

for (const r of results) console.log(JSON.stringify(r));
for (const w of warnings) console.log(`WARN  ${w}`);
for (const e of errors) console.log(`ERROR ${e}`);
console.log(errors.length ? `FAILED: ${errors.length} error(s)` : `PASSED: ${dirs.length} skill(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
