#!/usr/bin/env node
// Repository hygiene for the cloud track (O-09, CL-002). Read-only; exit 1 on any finding.
// - No secrets, local Worker state or database files tracked anywhere in the repository.
// - wrangler.jsonc stays a local-only configuration (no account, no routes, workers.dev off, placeholder D1 id,
//   cloud off by default, no remote bindings, only public vars).
// - No package script can deploy, create remote resources, log in or set secrets.
// - No credential-shaped string in any tracked file under cloud/.
// Usage: node scripts/check-hygiene.mjs   (from cloud/worker or anywhere inside the repository)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripJsonc } from './jsonc.mjs';

const WORKER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: WORKER, encoding: 'utf8' }).trim();
// Tracked files plus new files that are not ignored: the check works before the first commit of a file too.
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: 1 << 28,
})
  .split('\0')
  .filter(Boolean);
const findings = [];
const fail = (msg) => findings.push(msg);

// 1. Forbidden tracked files
const FORBIDDEN = [
  [/(^|\/)\.dev\.vars(?!\.example$)/, 'Worker secrets file (.dev.vars)'],
  [/(^|\/)\.env(\.|$)/, 'environment file (.env)'],
  [/(^|\/)\.wrangler\//, 'local Wrangler state (.wrangler/)'],
  [/\.(sqlite3?|db|db-wal|db-shm)$/, 'database file'],
  [/\.sql$/, 'SQL file outside cloud/worker/migrations (database exports never enter Git)'],
  [/\.(pem|key|p12|pfx)$/, 'key material'],
];
for (const f of tracked)
  for (const [re, what] of FORBIDDEN) {
    if (what.startsWith('SQL') && /^cloud\/worker\/migrations\/\d{4}_[a-z0-9_]+\.sql$/.test(f)) continue;
    if (re.test(f)) fail(`tracked ${what}: ${f}`);
  }

// 2. wrangler.jsonc stays local-only
const wranglerText = readFileSync(join(WORKER, 'wrangler.jsonc'), 'utf8');
const cfg = JSON.parse(stripJsonc(wranglerText));
const PUBLIC_VARS = new Set(['APP_ORIGIN', 'APP_URL', 'GITHUB_CLIENT_ID', 'CLOUD_MODE']);
if ('account_id' in cfg) fail('wrangler.jsonc: account_id must not be set before CL-005');
for (const k of ['route', 'routes', 'env', 'secrets', 'services', 'kv_namespaces', 'r2_buckets', 'ai'])
  if (k in cfg) fail(`wrangler.jsonc: "${k}" is not part of the local configuration`);
if (cfg.workers_dev !== false) fail('wrangler.jsonc: workers_dev must be false until CL-005');
if (cfg.vars?.CLOUD_MODE !== 'off') fail('wrangler.jsonc: CLOUD_MODE must default to "off"');
for (const k of Object.keys(cfg.vars ?? {}))
  if (!PUBLIC_VARS.has(k))
    fail(`wrangler.jsonc: var ${k} is not an approved public var (secrets go to wrangler secret put)`);
for (const d of cfg.d1_databases ?? []) {
  if (d.database_id !== '00000000-0000-0000-0000-000000000000')
    fail('wrangler.jsonc: D1 database_id must be the all-zero local placeholder');
  if (d.remote === true || 'preview_database_id' in d) fail('wrangler.jsonc: no remote or preview D1 binding');
}
if (/"remote"\s*:\s*true/.test(wranglerText)) fail('wrangler.jsonc: remote bindings are not allowed');

// 2b. CL-005 deployment template: placeholders only; the filled copy (account-specific ids) is never tracked
const TEMPLATE = 'cloud/worker/deploy/wrangler.deploy.example.jsonc';
for (const f of tracked)
  if (/(^|\/)wrangler[^/]*\.(jsonc?|toml)$/.test(f) && f !== 'cloud/worker/wrangler.jsonc' && f !== TEMPLATE)
    fail(`tracked Wrangler configuration ${f}: only wrangler.jsonc (local) and the deploy template may be tracked`);
if (!tracked.includes(TEMPLATE)) fail(`missing ${TEMPLATE}`);
else {
  const tpl = JSON.parse(stripJsonc(readFileSync(join(ROOT, TEMPLATE), 'utf8')));
  if ('account_id' in tpl) fail('deploy template: account_id must not be written in a tracked file');
  for (const [name, env] of Object.entries(tpl.env ?? {})) {
    if (!/^<[A-Z0-9_]+>$/.test(env.vars?.GITHUB_CLIENT_ID ?? ''))
      fail(`deploy template env.${name}: GITHUB_CLIENT_ID must stay a <PLACEHOLDER>`);
    for (const d of env.d1_databases ?? [])
      if (!/^<[A-Z0-9_]+>$/.test(d.database_id ?? ''))
        fail(`deploy template env.${name}: database_id must stay a <PLACEHOLDER>`);
    for (const k of Object.keys(env.vars ?? {}))
      if (!PUBLIC_VARS.has(k)) fail(`deploy template env.${name}: var ${k} is not an approved public var`);
  }
  if (tpl.env?.production?.vars?.CLOUD_MODE !== 'off')
    fail('deploy template: production CLOUD_MODE must start "off" (turned on only after the smoke checks)');
}

// 3. Package scripts cannot deploy or provision
const pkg = JSON.parse(readFileSync(join(WORKER, 'package.json'), 'utf8'));
for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
  if (
    /wrangler\s+(deploy|publish|login|secret|versions|rollback|delete)|--remote|d1\s+(create|delete|export|time-travel)/.test(
      cmd,
    )
  )
    fail(`package.json script "${name}" reaches Cloudflare: ${cmd}`);
  if (/wrangler\s+dev\b/.test(cmd) && !/--local\b/.test(cmd))
    fail(`package.json script "${name}": wrangler dev must use --local`);
}

// 4. No credential-shaped strings in tracked files under cloud/
const SECRET_SHAPES = [
  [/gh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub token'],
  [/github_pat_[A-Za-z0-9_]{40,}/, 'GitHub fine-grained token'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/AKIA[0-9A-Z]{16}/, 'AWS key'],
  // a literal value given to a secret name: quoted in code/JSON, or KEY=value in a .env/.dev.vars-style line
  // (identifiers such as `client_secret: clientSecret` and `<placeholder>` values in .dev.vars.example are not values)
  [
    /\b(client_secret|api_token|CLOUDFLARE_API_TOKEN|GITHUB_CLIENT_SECRET|OWNER_GITHUB_ID|STATE_KEY|ACCESS_KEY)["']?\s*[:=]\s*["'][^"'\s<]{8,}/,
    'secret assignment',
  ],
  [
    /^\s*(CLOUDFLARE_API_TOKEN|GITHUB_CLIENT_SECRET|OWNER_GITHUB_ID|STATE_KEY|ACCESS_KEY)\s*=\s*(?!<)[^\s#]{8,}/m,
    'secret assignment',
  ],
  [/[A-Za-z0-9._%+-]+@(?!example\.|anthropic\.com)[A-Za-z0-9.-]+\.(com|net|org|io)\b/, 'e-mail address'],
];
for (const f of tracked.filter((f) => f.startsWith('cloud/') && !f.endsWith('package-lock.json'))) {
  const text = readFileSync(join(ROOT, f), 'utf8');
  for (const [re, what] of SECRET_SHAPES) if (re.test(text)) fail(`${what}-shaped string in ${f}`);
}

const checked = tracked.length;
if (findings.length) {
  console.error(`FAILED: ${findings.length} finding(s)\n${findings.map((f) => `  - ${f}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `PASSED: ${checked} tracked or new files, wrangler.jsonc local-only, ${Object.keys(pkg.scripts ?? {}).length} scripts, no secret shapes in cloud/`,
);
