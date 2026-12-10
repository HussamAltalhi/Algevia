#!/usr/bin/env node
// CL-005 pre-deployment check — OFFLINE: reads files only, never contacts Cloudflare or GitHub, never deploys.
// Usage (from cloud/worker): node scripts/preflight.mjs --env staging|production [--config wrangler.deploy.jsonc]
// Exit 0 with the exact next commands for that environment, or exit 1 with every finding.
// docs/cloud/CL-005_RELEASE_GUIDE.md explains each rule.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJsonc } from './jsonc.mjs';

const WORKER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PAGES_ORIGIN = 'https://hussamaltalhi.github.io';
export const PAGES_URL = 'https://hussamaltalhi.github.io/Algevia/';
export const SECRET_NAMES = ['GITHUB_CLIENT_SECRET', 'OWNER_GITHUB_ID', 'STATE_KEY', 'ACCESS_KEY'];
const PUBLIC_VARS = new Set(['APP_ORIGIN', 'APP_URL', 'GITHUB_CLIENT_ID', 'CLOUD_MODE']);
const DB_NAMES = { staging: 'algevia-personal-staging', production: 'algevia-personal' };
// Keys that would add paid features, other products, or routes on a zone: not part of the approved design.
const FORBIDDEN_KEYS = [
  'limits',
  'usage_model',
  'placement',
  'tail_consumers',
  'logpush',
  'routes',
  'route',
  'kv_namespaces',
  'r2_buckets',
  'queues',
  'durable_objects',
  'services',
  'ai',
  'vectorize',
  'browser',
  'hyperdrive',
  'analytics_engine_datasets',
  'workflows',
  'triggers',
  'secrets_store_secrets',
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LOOPBACK = /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/;

/** Checks a parsed deployment configuration for one environment; returns the findings (empty = ready). */
export function checkConfig(cfg, envName, { schemaVersion, migrations, compatibilityDate }) {
  const f = [];
  if (envName !== 'staging' && envName !== 'production') return [`unknown environment "${envName}"`];
  // Placeholders are checked only where this deployment reads them: the top level and env.<envName> (the other
  // environment may still be unfilled). GITHUB_CLIENT_ID may stay a placeholder while CLOUD_MODE is "off": the Worker
  // does not read it then, and the OAuth App can only be registered once the deployed Worker's URL is known.
  const PH = /<[A-Z0-9_]+>/;
  const { env: _envs, ...top } = cfg;
  const own = structuredClone(cfg.env?.[envName] ?? {});
  if (own.vars?.CLOUD_MODE === 'off' && PH.test(own.vars?.GITHUB_CLIENT_ID ?? '')) delete own.vars.GITHUB_CLIENT_ID;
  if (PH.test(JSON.stringify(top)) || PH.test(JSON.stringify(own)))
    f.push(`placeholders <...> are still present in env.${envName} or at the top level: fill in those values`);
  if (cfg.name !== 'algevia-personal-api') f.push('name must be "algevia-personal-api"');
  if (cfg.main !== 'src/index.ts') f.push('main must be "src/index.ts"');
  if (cfg.compatibility_date !== compatibilityDate)
    f.push(`compatibility_date must equal wrangler.jsonc (${compatibilityDate}), the date the tests ran with`);
  for (const k of FORBIDDEN_KEYS) if (k in cfg) f.push(`top-level "${k}" is not part of the approved design`);
  if (cfg.vars || cfg.d1_databases) f.push('top-level vars/d1_databases: put them only inside env.<name>');
  if (cfg.observability?.enabled !== false) f.push('observability.enabled must be false (no stored Workers Logs)');
  const env = cfg.env?.[envName];
  if (!env) return [...f, `env.${envName} is missing`];
  for (const k of FORBIDDEN_KEYS) if (k in env) f.push(`env.${envName}.${k} is not part of the approved design`);
  if (env.observability && env.observability.enabled !== false)
    f.push(`env.${envName}.observability must stay disabled`);
  const vars = env.vars ?? {};
  for (const k of Object.keys(vars)) {
    if (SECRET_NAMES.includes(k)) f.push(`${k} is a secret: use \`wrangler secret put ${k} --env ${envName}\``);
    else if (!PUBLIC_VARS.has(k)) f.push(`var ${k} is not an approved public var`);
  }
  for (const k of PUBLIC_VARS) if (typeof vars[k] !== 'string') f.push(`var ${k} is required`);
  if (!['off', 'read-only', 'on'].includes(vars.CLOUD_MODE)) f.push('CLOUD_MODE must be "off", "read-only" or "on"');
  const clientPending = vars.CLOUD_MODE === 'off' && PH.test(vars.GITHUB_CLIENT_ID ?? '');
  if (
    typeof vars.GITHUB_CLIENT_ID === 'string' &&
    !clientPending &&
    !/^[A-Za-z0-9._-]{4,64}$/.test(vars.GITHUB_CLIENT_ID)
  )
    f.push('GITHUB_CLIENT_ID has an unexpected form (a placeholder is allowed only while CLOUD_MODE is "off")');
  if (envName === 'production') {
    if (vars.APP_ORIGIN !== PAGES_ORIGIN) f.push(`production APP_ORIGIN must be ${PAGES_ORIGIN}`);
    if (vars.APP_URL !== PAGES_URL) f.push(`production APP_URL must be ${PAGES_URL}`);
  } else {
    if (!(vars.APP_ORIGIN === PAGES_ORIGIN || LOOPBACK.test(vars.APP_ORIGIN ?? '')))
      f.push('staging APP_ORIGIN must be a loopback origin (local build) or the GitHub Pages origin');
    if (
      typeof vars.APP_URL !== 'string' ||
      !vars.APP_URL.startsWith(`${vars.APP_ORIGIN}/`) ||
      !vars.APP_URL.endsWith('/')
    )
      f.push('staging APP_URL must be under APP_ORIGIN and end with "/"');
  }
  if (env.workers_dev !== true) f.push(`env.${envName}.workers_dev must be true (no custom domain or route is used)`);
  if (env.preview_urls !== false) f.push(`env.${envName}.preview_urls must be false (no extra public URLs)`);
  const dbs = env.d1_databases ?? [];
  if (dbs.length !== 1) f.push(`env.${envName} needs exactly one D1 binding`);
  for (const d of dbs) {
    if (d.binding !== 'DB') f.push('the D1 binding must be named DB');
    if (d.database_name !== DB_NAMES[envName]) f.push(`database_name must be "${DB_NAMES[envName]}"`);
    if (!UUID.test(d.database_id ?? '') || /^0{8}-/.test(d.database_id))
      f.push('database_id must be the real id printed by `wrangler d1 create` (not the local placeholder)');
    if (d.migrations_dir !== 'migrations') f.push('migrations_dir must be "migrations"');
    if (d.remote !== undefined || d.preview_database_id !== undefined)
      f.push('no remote/preview_database_id options on the binding');
  }
  const other = cfg.env?.[envName === 'staging' ? 'production' : 'staging'];
  const otherId = other?.d1_databases?.[0]?.database_id;
  if (otherId && otherId === dbs[0]?.database_id) f.push('staging and production must use different databases');
  const otherClient = other?.vars?.GITHUB_CLIENT_ID;
  if (otherClient && !PH.test(otherClient) && otherClient === vars.GITHUB_CLIENT_ID)
    f.push('staging and production must use different GitHub OAuth Apps (one callback URL each)');
  const last = migrations.at(-1);
  if (!last || Number(last.slice(0, 4)) !== schemaVersion)
    f.push(`the newest migration (${last}) does not match SCHEMA_VERSION ${schemaVersion} in src/config.ts`);
  return f;
}

/** The commands the owner runs next for this environment (printed, never executed here). */
export function nextCommands(envName, cfgFile) {
  const c = `--config ${cfgFile} --env ${envName}`;
  const db = DB_NAMES[envName];
  return [
    `npx wrangler d1 migrations list ${db} --remote ${c}`,
    `npx wrangler d1 migrations apply ${db} --remote ${c}`,
    ...SECRET_NAMES.map((s) =>
      s === 'STATE_KEY' || s === 'ACCESS_KEY'
        ? `node scripts/new-key.mjs | npx wrangler secret put ${s} ${c}`
        : `npx wrangler secret put ${s} ${c}`,
    ),
    `npx wrangler deploy ${c}`,
    `node scripts/verify-worker.mjs https://algevia-personal-api-${envName}.<your-subdomain>.workers.dev`,
  ];
}

function readContext() {
  const configTs = readFileSync(join(WORKER, 'src', 'config.ts'), 'utf8');
  const schemaVersion = Number(/export const SCHEMA_VERSION = (\d+);/.exec(configTs)?.[1]);
  const migrations = readdirSync(join(WORKER, 'migrations'))
    .filter((x) => /^\d{4}_[a-z0-9_]+\.sql$/.test(x))
    .sort();
  const local = parseJsonc(readFileSync(join(WORKER, 'wrangler.jsonc'), 'utf8'));
  return { schemaVersion, migrations, compatibilityDate: local.compatibility_date };
}

function main(argv) {
  const arg = (name, fallback) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : fallback;
  };
  const envName = arg('--env');
  const cfgFile = arg('--config', 'wrangler.deploy.jsonc');
  const path = resolve(WORKER, cfgFile);
  if (!envName) {
    console.error('usage: node scripts/preflight.mjs --env staging|production [--config wrangler.deploy.jsonc]');
    return 2;
  }
  if (!existsSync(path)) {
    console.error(`FAILED: ${cfgFile} not found — copy deploy/wrangler.deploy.example.jsonc to it and fill it in`);
    return 1;
  }
  const findings = checkConfig(parseJsonc(readFileSync(path, 'utf8')), envName, readContext());
  try {
    const ignored = execFileSync('git', ['check-ignore', '-q', path], { cwd: WORKER, stdio: 'ignore' });
    void ignored;
  } catch {
    if (cfgFile !== 'deploy/wrangler.deploy.example.jsonc')
      findings.push(`${cfgFile} is not git-ignored: account-specific ids must not be committed`);
  }
  if (findings.length) {
    console.error(`FAILED (${envName}): ${findings.length} finding(s)\n${findings.map((x) => `  - ${x}`).join('\n')}`);
    return 1;
  }
  console.log(`PASSED (${envName}): ${cfgFile} is ready. Next, after \`npm run check\` passes and with approval:`);
  for (const line of nextCommands(envName, cfgFile)) console.log(`  ${line}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exit(main(process.argv.slice(2)));
