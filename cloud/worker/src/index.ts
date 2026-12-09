// Algevia private Worker API (/v1). CL-002 foundation: routing, configuration, CORS, security headers, error format,
// health check, and default-deny for every private route until owner sign-in exists (CL-003).
// Order for every request: configuration → route (404) → preflight → method (405) → cloud mode (503) → owner (401)
// → body/query validation → handler. Nothing reads a body or touches D1 before the owner check.
import { requireOwner, type Principal } from './auth.ts';
import { API_VERSION, MAX_BODY_BYTES, SCHEMA_VERSION, readConfig, type Config, type Env } from './config.ts';
import { ApiError, errorResponse, finish, json, preflight, readJsonBody } from './http.ts';
import { ULID, validateChangesQuery, validatePushRequest } from './validate.ts';

interface Context {
  request: Request;
  env: Env;
  config: Config;
  url: URL;
  params: string[];
  principal: Principal | null;
}

interface Method {
  /** Needs the owner (every route except health). */
  auth: boolean;
  /** Changes data: refused in read-only mode. */
  write: boolean;
  handler: (ctx: Context) => Promise<Response>;
}

interface Route {
  name: string;
  pattern: RegExp;
  methods: Record<string, Method>;
}

const notYet = (task: string) => async (): Promise<Response> => {
  throw new ApiError('not_implemented', `arrives with ${task}`);
};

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
        handler: async ({ request }) => {
          validatePushRequest(await readJsonBody(request, MAX_BODY_BYTES));
          return notYet('CL-004')();
        },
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
        handler: async ({ url }) => {
          validateChangesQuery(url.searchParams);
          return notYet('CL-004')();
        },
      },
    },
  },
  {
    name: 'sessions',
    pattern: /^\/v1\/sessions$/,
    methods: { GET: { auth: true, write: false, handler: notYet('CL-003') } },
  },
  {
    name: 'session',
    pattern: new RegExp(`^/v1/sessions/(${ULID.source.slice(1, -1)})$`),
    methods: { DELETE: { auth: true, write: true, handler: notYet('CL-003') } },
  },
  {
    name: 'logout',
    pattern: /^\/v1\/auth\/logout$/,
    methods: { POST: { auth: true, write: true, handler: notYet('CL-003') } },
  },
];

function matchRoute(pathname: string): { route: Route; params: string[] } | null {
  for (const route of ROUTES) {
    const m = route.pattern.exec(pathname);
    if (m) return { route, params: m.slice(1) };
  }
  return null;
}

function unexpected(err: unknown): ApiError {
  // D1 reports its failures (including an exhausted daily limit) as errors whose message starts with "D1_".
  const message = err instanceof Error ? err.message : '';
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
      const principal = method.auth ? await requireOwner(request) : null;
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
