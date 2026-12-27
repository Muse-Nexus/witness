/**
 * Sign in with Google (SPEC §8, "Google sign-in"): OpenID Connect with an ID token only.
 *
 * Google posts a signed note saying who the person is, and this file checks it: signed by
 * Google, made for this Witness, for this browser's request, and not expired. No access to
 * anything in the person's Google account is asked for or given, and there is no client
 * secret to keep: the client id is public.
 */
import { base64UrlDecode } from './crypto.js';

export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
/** Clocks differ a little; a token from "the future" by more than this is refused. */
const CLOCK_SKEW_S = 300;
const KEYS_TTL_MS = 60 * 60 * 1000;
/** A key id we do not know may be new; asking Google again is allowed this often. */
const KEYS_RETRY_MS = 60 * 1000;

type Jwk = JsonWebKey & { kid?: string };
let keys: { at: number; byId: Map<string, Jwk> } | null = null;

/** Tests only: forget Google's keys. */
export function forgetGoogleKeys(): void {
  keys = null;
}

async function signingKey(kid: string, now: number): Promise<Jwk | null> {
  const age = keys ? now - keys.at : Infinity;
  const known = keys?.byId.get(kid);
  if (known && age >= 0 && age < KEYS_TTL_MS) return known;
  if (keys && !known && age >= 0 && age < KEYS_RETRY_MS) return null;
  const res = await fetch(GOOGLE_KEYS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`google keys: ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  keys = { at: now, byId: new Map((body.keys ?? []).flatMap((k) => (k.kid && k.kty === 'RSA' ? [[k.kid, k] as const] : []))) };
  return keys.byId.get(kid) ?? null;
}

function part(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(base64UrlDecode(value)));
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export interface GoogleIdentity {
  email: string;
  /**
   * Google runs this mailbox: a Gmail address, or one in the Google Workspace that signed it.
   * For any other address Google only knows it was the person's once, so it does not count as
   * proof that it still is.
   */
  runsMailbox: boolean;
}

/** Who a Google ID token says this is, or null when any check fails. Throws only when Google's keys cannot be read. */
export async function verifyGoogleIdToken(token: string, expect: { clientId: string; nonce: string; now: number }): Promise<GoogleIdentity | null> {
  const parts = token.split('.');
  if (parts.length !== 3 || token.length > 8192) return null;
  const [head, body, signature] = parts as [string, string, string];
  const header = part(head);
  // The algorithm is fixed here, never taken from the token.
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
  const jwk = await signingKey(header.kid, expect.now);
  if (!jwk) return null;
  let signed: boolean;
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    signed = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, base64UrlDecode(signature), new TextEncoder().encode(`${head}.${body}`));
  } catch {
    return null;
  }
  if (!signed) return null;

  const claims = part(body);
  if (!claims) return null;
  const nowS = expect.now / 1000;
  if (typeof claims.iss !== 'string' || !ISSUERS.has(claims.iss)) return null;
  if (claims.aud !== expect.clientId) return null;
  if (claims.nonce !== expect.nonce) return null;
  if (typeof claims.exp !== 'number' || claims.exp <= nowS) return null;
  if (typeof claims.iat !== 'number' || claims.iat > nowS + CLOCK_SKEW_S) return null;
  if (claims.email_verified !== true || typeof claims.email !== 'string') return null;
  const email = claims.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const domain = email.slice(email.lastIndexOf('@') + 1);
  const hosted = typeof claims.hd === 'string' ? claims.hd.toLowerCase() : null;
  return { email, runsMailbox: domain === 'gmail.com' || domain === 'googlemail.com' || hosted === domain };
}
