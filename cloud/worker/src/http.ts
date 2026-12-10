// Response helpers: security headers on every response, exact-origin CORS, one error format
// (docs/cloud/API_DESIGN.md §1–2, docs/cloud/SECURITY_AND_PRIVACY.md §4).

export type ErrorCode =
  | 'invalid_request'
  | 'unauthenticated'
  | 'not_found'
  | 'method_not_allowed'
  | 'checkpoint_expired'
  | 'payload_too_large'
  | 'unsupported_media_type'
  | 'not_implemented'
  | 'unavailable'
  | 'internal_error';

export const STATUS: Record<ErrorCode, number> = {
  invalid_request: 400,
  unauthenticated: 401,
  not_found: 404,
  method_not_allowed: 405,
  checkpoint_expired: 410,
  payload_too_large: 413,
  unsupported_media_type: 415,
  not_implemented: 501,
  unavailable: 503,
  internal_error: 500,
};

/** An error that becomes a JSON error response. `message` names a field path or a rule, never request data. */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly headers: Record<string, string>;
  constructor(code: ErrorCode, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.code = code;
    this.headers = headers;
  }
}

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
};

export const CORS_ALLOW_METHODS = 'GET, POST, DELETE';
export const CORS_ALLOW_HEADERS = 'Authorization, Content-Type';
export const CORS_MAX_AGE = '600';

/** Adds the security headers, `Vary: Origin` and — only for the exact configured origin — the CORS header. */
export function finish(response: Response, requestOrigin: string | null, appOrigin: string | null): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  headers.set('Vary', 'Origin');
  if (appOrigin !== null && requestOrigin === appOrigin) headers.set('Access-Control-Allow-Origin', appOrigin);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

export function errorResponse(err: ApiError): Response {
  return json({ error: { code: err.code, message: err.message } }, STATUS[err.code], err.headers);
}

/** Preflight answer. CORS headers only when the origin matches; the browser blocks every other origin. */
export function preflight(requestOrigin: string | null, appOrigin: string): Response {
  const headers: Record<string, string> = {};
  if (requestOrigin === appOrigin) {
    headers['Access-Control-Allow-Methods'] = CORS_ALLOW_METHODS;
    headers['Access-Control-Allow-Headers'] = CORS_ALLOW_HEADERS;
    headers['Access-Control-Max-Age'] = CORS_MAX_AGE;
  }
  return new Response(null, { status: 204, headers });
}

/**
 * Reads a JSON body with the size cap enforced from Content-Length and again while streaming (a missing or false
 * Content-Length cannot get past it). Throws ApiError 415 / 413 / 400.
 */
export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (type !== 'application/json')
    throw new ApiError('unsupported_media_type', 'Content-Type must be application/json');
  const declared = request.headers.get('Content-Length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes))
    throw new ApiError('payload_too_large', `body exceeds ${maxBytes} bytes`);
  if (!request.body) throw new ApiError('invalid_request', 'body: required');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ApiError('payload_too_large', `body exceeds ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    throw new ApiError('invalid_request', 'body: not valid UTF-8');
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError('invalid_request', 'body: not valid JSON');
  }
}
