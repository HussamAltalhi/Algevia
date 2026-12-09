// Algevia private Worker API (/v1). CL-002: routing, configuration, CORS, security headers, error format, health.
// CL-003: owner sign-in with a GitHub OAuth App, sessions, refresh and logout (src/signin.ts); every private route
// needs a valid 15-minute access token of a live session (src/auth.ts).
// Order for every request: configuration → route (404) → preflight → method (405) → cloud mode (503) → owner (401)
// → body/query validation → handler. Nothing reads a body or touches D1 before the owner check.
import { requireOwner, type Principal } from './auth.ts';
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
}

/** Sign-in settings; always present when cloud mode is not "off" (readConfig fails closed otherwise). */
const authOf = (ctx: Context): AuthConfig => ctx.config.auth!;

interface Method {
  /** Needs the owner (every route except health). */
  auth: boolean;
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
        auth: true,
        write: true,
        handler: async (ctx) => push(ctx.env.DB, await readJsonBody(ctx.request, MAX_BODY_BYTES)),
      },
    },
  },
  {
    name: 'sync_changes',
    pattern: /^\/v1\/sync\/changes$/,
    methods: {
      GET: {
        auth: true,
        write: false,
        handler: async (ctx) => changes(ctx.env.DB, validateChangesQuery(ctx.url.searchParams)),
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

export async function handle(request: Request, env: Env): Promise<Response> {
  const started = Date.now();
  const origin = request.headers.get('Origin');
  const config = readConfig(env);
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
      const principal = method.auth ? await requireOwner(request, env.DB, config.auth) : null;
      response = await method.handler({ request, env, config, url, params: match.params, principal });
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
