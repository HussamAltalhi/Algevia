// Owner authentication — default deny until CL-003.
//
// CL-003 replaces `verifyAccessToken` with the 15-minute HMAC access token of docs/cloud/AUTHENTICATION.md §5. Until
// then no request can authenticate: every private route answers 401 before it reads the body or touches D1, whatever
// the Authorization header, Origin or body contain. There is no bypass, flag, debug route or test-only secret.
import { ApiError } from './http.ts';

export interface Principal {
  sessionId: string;
}

const BEARER = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/;

/** Extracts a syntactically valid bearer token, or null. Never logs or echoes the token. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (header === null || header.length > 2048) return null;
  const m = BEARER.exec(header);
  return m ? m[1]! : null;
}

/** CL-002: no token format is accepted yet. */
async function verifyAccessToken(_token: string): Promise<Principal | null> {
  return null;
}

/** Returns the authenticated owner session or throws 401. */
export async function requireOwner(request: Request): Promise<Principal> {
  const token = bearerToken(request);
  const principal = token === null ? null : await verifyAccessToken(token);
  if (principal === null)
    throw new ApiError('unauthenticated', 'a valid access token is required', {
      'WWW-Authenticate': 'Bearer realm="algevia"',
    });
  return principal;
}
