// GitHub OAuth App web flow, server side (GitHub Docs "Authorizing OAuth apps" and REST "OAuth authorizations",
// API version 2026-03-10, both checked 2026-12-09). No scope is requested: the public profile, which holds the
// durable numeric id, needs none. GitHub's token is used once for GET /user and then revoked; it is never stored,
// logged or sent to the browser.

export const GITHUB_AUTHORIZE = 'https://github.com/login/oauth/authorize';
export const GITHUB_TOKEN = 'https://github.com/login/oauth/access_token';
export const GITHUB_API = 'https://api.github.com';
const API_VERSION = '2026-03-10';
const USER_AGENT = 'algevia-personal-api';
const TIMEOUT_MS = 8000;

export class ProviderError extends Error {}

/** The URL GitHub's sign-in page is reached at (PKCE S256, state, no scope, no sign-up offer). */
export function authorizeUrl(clientId: string, redirectUri: string, state: string, codeChallenge: string): string {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    allow_signup: 'false',
  });
  return `${GITHUB_AUTHORIZE}?${q.toString()}`;
}

async function call(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new ProviderError('github unreachable');
  }
}

/** Exchanges the authorization code (with the PKCE verifier) for a GitHub user token. */
export async function exchangeCode(
  clientId: string,
  clientSecret: string,
  code: string,
  redirectUri: string,
  codeVerifier: string,
): Promise<string> {
  const res = await call(GITHUB_TOKEN, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': USER_AGENT,
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    }).toString(),
  });
  if (res.status !== 200) throw new ProviderError('token exchange failed');
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ProviderError('token exchange returned no JSON');
  }
  const token = (body as { access_token?: unknown } | null)?.access_token;
  if (typeof token !== 'string' || !/^[\x21-\x7e]{10,512}$/.test(token)) throw new ProviderError('no access token');
  return token;
}

/** GET /user → the durable numeric id as a decimal string. */
export async function fetchUserId(token: string): Promise<string> {
  const res = await call(`${GITHUB_API}/user`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': USER_AGENT,
      'X-GitHub-Api-Version': API_VERSION,
    },
  });
  if (res.status !== 200) throw new ProviderError('user lookup failed');
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ProviderError('user lookup returned no JSON');
  }
  const id = (body as { id?: unknown } | null)?.id;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) throw new ProviderError('no numeric user id');
  return String(id);
}

/** Revokes the GitHub token (DELETE /applications/{client_id}/token, Basic auth). Best effort: never throws. */
export async function revokeToken(clientId: string, clientSecret: string, token: string): Promise<boolean> {
  try {
    const res = await call(`${GITHUB_API}/applications/${encodeURIComponent(clientId)}/token`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
        'X-GitHub-Api-Version': API_VERSION,
      },
      body: JSON.stringify({ access_token: token }),
    });
    return res.status === 204;
  } catch {
    return false;
  }
}
