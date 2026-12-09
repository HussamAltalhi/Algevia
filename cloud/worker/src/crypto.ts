// WebCrypto helpers (no dependency). Random values come from crypto.getRandomValues; comparisons of secrets use
// HMAC/ECDSA verification or a constant-time loop, never `===` on the secret itself.

const enc = new TextEncoder();

export function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Decodes base64url (or standard base64); null when malformed. */
export function fromB64(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(text)) return null;
  try {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** 32 random bytes as base64url (43 characters): refresh tokens, hand-off codes, PKCE verifiers, state nonces. */
export function randomToken(): string {
  return b64url(randomBytes(32));
}

export async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

export async function sha256Hex(text: string): Promise<string> {
  return [...(await sha256(text))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** PKCE S256 challenge of a verifier (RFC 7636): base64url(SHA-256(verifier)), 43 characters. */
export async function s256(verifier: string): Promise<string> {
  return b64url(await sha256(verifier));
}

/** Constant-time comparison of two strings of public length. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hmacKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function hmacSign(key: CryptoKey, message: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message))));
}

/** Verifies an HMAC with WebCrypto (constant time). */
export async function hmacVerify(key: CryptoKey, message: string, signature: string): Promise<boolean> {
  const sig = fromB64(signature);
  // only the canonical encoding is accepted: base64url has unused low bits in its last character, so several strings
  // decode to the same bytes (a token's signature must not be malleable)
  if (sig === null || sig.length !== 32 || b64url(sig) !== signature) return false;
  return crypto.subtle.verify('HMAC', key, sig, enc.encode(message));
}

const SEAL_AAD = enc.encode('algevia-oauth-v1');

export async function aesKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

/** Encrypts and authenticates a JSON value: base64url(iv ‖ AES-GCM ciphertext). */
export async function seal(key: CryptoKey, value: unknown): Promise<string> {
  const iv = randomBytes(12);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: SEAL_AAD },
      key,
      enc.encode(JSON.stringify(value)),
    ),
  );
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64url(out);
}

/** Opens a sealed value; null when it was altered, sealed with another key or is not valid JSON. */
export async function unseal(key: CryptoKey, sealed: string): Promise<unknown> {
  const bytes = fromB64(sealed);
  if (bytes === null || bytes.length < 12 + 16 || bytes.length > 2048) return null;
  try {
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: SEAL_AAD },
      key,
      bytes.slice(12),
    );
    return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(pt)) as unknown;
  } catch {
    return null;
  }
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A ULID (48-bit time + 80 random bits, Crockford base32): session ids. */
export function ulid(now: number): string {
  let time = '';
  let t = now;
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[t % 32]! + time;
    t = Math.floor(t / 32);
  }
  let rand = '';
  for (const b of randomBytes(16)) rand += CROCKFORD[b % 32]!;
  return time + rand;
}

/** Imports a P-256 public key given as a JWK; null when it is not a valid P-256 point. */
export async function importP256(jwk: JsonWebKey): Promise<CryptoKey | null> {
  try {
    return await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  } catch {
    return null;
  }
}

/** Verifies an ECDSA P-256 / SHA-256 signature in IEEE P1363 form (r ‖ s, 64 bytes, base64url). */
export async function ecdsaVerify(key: CryptoKey, message: string, signature: string): Promise<boolean> {
  const sig = fromB64(signature);
  if (sig === null || sig.length !== 64) return false;
  try {
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, enc.encode(message));
  } catch {
    return false;
  }
}
