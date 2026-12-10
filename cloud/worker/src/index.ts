// Algevia private Worker API (/v1). CL-002: routing, configuration, CORS, security headers, error format, health.
// CL-003: owner sign-in with a GitHub OAuth App, sessions, refresh and logout (src/signin.ts); every private route
// needs a valid 15-minute access token of a live session (src/auth.ts).
// Order for every request: configuration → route (404) → preflight → method (405) → cloud mode (503) → owner (401)
// → body/query validation → handler. Nothing reads a body or touches D1 before the owner's token is verified (HMAC
// and expiry, no D1). Sync routes ('in-batch', D-59) then confirm the session inside their own first D1 batch and
// check it before using anything else from that batch; other private routes confirm it in a batch of its own first.
import { requireOwner, verifyOwnerToken, type OwnerCheck, type Principal } from './auth.ts';
import {
  API_VERSION,
  MAX_AUTH_BODY_BYTES,
  MAX_BODY_BYTES,
  SCHEMA_VERSION,
  readConfig,
  type AuthConfig,
  type Config,
  type Env,
} from './config.ts';
import { ApiError, errorResponse, finish, json, preflight, readJsonBody } from './http.ts';
import { callback, createSession, deleteSession, listSessions, refresh, revokeSession, start } from './signin.ts';
import { changes, push } from './sync.ts';
import { ULID, validateChangesQuery } from './validate.ts';

interface Context {
  request: Request;
  env: Env;
  config: Config;
  url: URL;
  params: string[];
  principal: Principal | null;
  /** For 'in-batch' routes: the session check the handler must run first in its first batch. */
  owner: OwnerCheck | null;
}

/** Sign-in settings; always present when cloud mode is not "off" (readConfig fails closed otherwise). */
const authOf = (ctx: Context): AuthConfig => ctx.config.auth!;

interface Method {
  /** Needs the owner (every route except health). 'in-batch': the handler runs the session check in its own first
   * D1 batch (ctx.owner), saving one D1 round trip; the token is still verified before the handler starts. */
  auth: boolean | 'in-batch';
  /** Changes learning data: refused in read-only mode. Sign-in, refresh, logout and session revocation are not
   * data writes and keep working, so the owner can still read and can always end a session (D-54). */
  write: boolean;
  handler: (ctx: Context) => Promise<Response>;
}

interface Route {
  name: string;
  pattern: RegExp;
  methods: Record<string, Method>;
}

const ROUTES: Route[] = [
  {
    name: 'health',
    pattern: /^\/v1\/health$/,
    methods: {
      GET: {
        auth: false,
        write: false,
        handler: async ({ config }) => json({ ok: true, api: API_VERSION, schema: SCHEMA_VERSION, mode: config.mode }),
      },
    },
  },
  {
    name: 'sync_push',
    pattern: /^\/v1\/sync\/push$/,
    methods: {
      POST: {
        auth: 'in-batch',
        write: true,
        handler: async (ctx) => push(ctx.env.DB, await readJsonBody(ctx.request, MAX_BODY_BYTES), ctx.owner!),
      },
    },
  },
  {
    name: 'sync_changes',
    pattern: /^\/v1\/sync\/changes$/,
    methods: {
      GET: {
        auth: 'in-batch',
        write: false,
        handler: async (ctx) => changes(ctx.env.DB, validateChangesQuery(ctx.url.searchParams), ctx.owner!),
      },
    },
  },
  {
    name: 'signin_start',
    pattern: /^\/v1\/auth\/github\/start$/,
    methods: { GET: { auth: false, write: false, handler: async (ctx) => start(ctx.url, authOf(ctx)) } },
  },
  {
    name: 'signin_callback',
    pattern: /^\/v1\/auth\/github\/callback$/,
    methods: {
      GET: {
        auth: false,
        write: false,
        handler: async (ctx) => callback(ctx.request, ctx.url, authOf(ctx), ctx.env.DB),
      },
    },
  },
  {
    name: 'signin_session',
    pattern: /^\/v1\/auth\/session$/,
    methods: {
      POST: {
        auth: false,
        write: false,
        handler: async (ctx) =>
          createSession(await readJsonBody(ctx.request, MAX_AUTH_BODY_BYTES), authOf(ctx), ctx.env.DB),
      },
    },
  },
  {
    name: 'refresh',
    pattern: /^\/v1\/auth\/refresh$/,
    methods: {
      POST: {
        auth: false,
        write: false,
        handler: async (ctx) => refresh(await readJsonBody(ctx.request, MAX_AUTH_BODY_BYTES), authOf(ctx), ctx.env.DB),
      },
    },
  },
  {
    name: 'sessions',
    pattern: /^\/v1\/sessions$/,
    methods: {
      GET: { auth: true, write: false, handler: async (ctx) => listSessions(ctx.env.DB, ctx.principal!.sessionId) },
    },
  },
  {
    name: 'session',
    pattern: new RegExp(`^/v1/sessions/(${ULID.source.slice(1, -1)})$`),
    methods: {
      DELETE: { auth: true, write: false, handler: async (ctx) => deleteSession(ctx.env.DB, ctx.params[0]!) },
    },
  },
  {
    name: 'logout',
    pattern: /^\/v1\/auth\/logout$/,
    methods: {
      POST: {
        auth: true,
        write: false,
        handler: async (ctx) => {
          await revokeSession(ctx.env.DB, ctx.principal!.sessionId);
          return new Response(null, { status: 204 });
        },
      },
    },
  },
];

function matchRoute(pathname: string): { route: Route; params: string[] } | null {
  for (const route of ROUTES) {
    const m = route.pattern.exec(pathname);
    if (m) return { route, params: m.slice(1) };
  }
  return null;
}

/**
 * Maps an unexpected error to a response. On the Free plan D1 refuses every query once the account's daily row-read or
 * row-write limit is reached ("exceeded D1's free tier daily row read limit", enforced since 2026-09-01) until 00:00
 * UTC: that is a 503 with Retry-After until the reset, so devices keep their queue and wait instead of retrying in a
 * loop (docs/cloud/COST_AND_CAPACITY.md §5). Other D1 failures ("D1_…") are a short 503; anything else a 500.
 */
export function unexpected(err: unknown, now = Date.now()): ApiError {
  const message = err instanceof Error ? err.message : '';
  if (/exceeded D1'?s free tier daily|daily row (read|write) limit/i.test(message)) {
    const d = new Date(now);
    const reset = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
    const seconds = Math.max(60, Math.ceil((reset - now) / 1000));
    return new ApiError('unavailable', 'daily database limit reached', { 'Retry-After': String(seconds) });
  }
  if (message.startsWith('D1_')) return new ApiError('unavailable', 'database unavailable', { 'Retry-After': '60' });
  return new ApiError('internal_error', 'unexpected error');
}

// The configuration is derived only from env, which is fixed for the life of an isolate (a new deployment or secret
// starts new isolates), so it is decoded once per isolate. Before D-59 every request decoded the keys into new arrays,
// which also defeated the per-key CryptoKey caches in auth.ts and signin.ts (WeakMaps keyed by those arrays).
const configs = new WeakMap<object, Config | null>();
function configOf(env: Env): Config | null {
  let c = configs.get(env);
  if (c === undefined) {
    c = readConfig(env);
    configs.set(env, c);
  }
  return c;
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const started = Date.now();
  const origin = request.headers.get('Origin');
  const config = configOf(env);
  let routeName = 'unknown';
  let response: Response;
  let code: string | undefined;
  try {
    if (config === null) throw new ApiError('unavailable', 'server configuration incomplete', { 'Retry-After': '300' });
    const url = new URL(request.url);
    const match = matchRoute(url.pathname);
    if (match === null) throw new ApiError('not_found', 'unknown route');
    routeName = match.route.name;
    if (request.method === 'OPTIONS') {
      response = preflight(origin, config.appOrigin);
    } else {
      const method = match.route.methods[request.method];
      if (method === undefined)
        throw new ApiError('method_not_allowed', 'method not allowed', {
          Allow: Object.keys(match.route.methods).join(', '),
        });
      if (routeName !== 'health') {
        if (config.mode === 'off')
          throw new ApiError('unavailable', 'cloud features are off', { 'Retry-After': '3600' });
        if (config.mode === 'read-only' && method.write)
          throw new ApiError('unavailable', 'the server is read-only', { 'Retry-After': '3600' });
      }
      const owner = method.auth === 'in-batch' ? await verifyOwnerToken(request, env.DB, config.auth) : null;
      const principal = method.auth === true ? await requireOwner(request, env.DB, config.auth) : null;
      try {
        response = await method.handler({ request, env, config, url, params: match.params, principal, owner });
      } catch (err) {
        // The body or query was refused before the handler's first batch: confirm the session first, so a revoked or
        // old-epoch token still gets 401 rather than a validation error (the order before D-59).
        if (owner !== null && !owner.checked && err instanceof ApiError)
          owner.check(await env.DB.batch(owner.statements));
        throw err;
      }
    }
  } catch (err) {
    const apiError = err instanceof ApiError ? err : unexpected(err);
    code = apiError.code;
    response = errorResponse(apiError);
  }
  // One line per request: route name (never the path, which can carry ids), method, status, error code, duration.
  // No headers, tokens, query strings or bodies (docs/cloud/SECURITY_AND_PRIVACY.md §2).
  console.log(
    JSON.stringify({
      route: routeName,
      method: request.method,
      status: response.status,
      code,
      ms: Date.now() - started,
    }),
  );
  return finish(response, origin, config?.appOrigin ?? null);
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env),
} satisfies ExportedHandler<Env>;
