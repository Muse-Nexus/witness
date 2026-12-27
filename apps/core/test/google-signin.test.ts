/** Sign in with Google (SPEC §8). Fictional people only; Google is played by a key made here. */
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { base64UrlEncode } from '../src/crypto.js';
import { config, type AppEnv } from '../src/env.js';
import { GOOGLE_KEYS_URL, forgetGoogleKeys } from '../src/google.js';
import worker from '../src/index.js';
import { ORIGIN, randomTestIp, signIn, testEnv, uniqueEmail, visibleText } from './helpers.js';

const CLIENT = '1234-abc.apps.googleusercontent.com';
const on: AppEnv = { ...testEnv, GOOGLE_CLIENT_ID: CLIENT, SIGNUPS: 'open' };
const json = (value: unknown) => base64UrlEncode(new TextEncoder().encode(JSON.stringify(value)));

let google: CryptoKeyPair;
let stranger: CryptoKeyPair;
let published: JsonWebKey;
const makeKey = () =>
  crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as Promise<CryptoKeyPair>;

beforeAll(async () => {
  [google, stranger] = await Promise.all([makeKey(), makeKey()]);
  published = (await crypto.subtle.exportKey('jwk', google.publicKey)) as JsonWebKey;
});
beforeEach(() => {
  forgetGoogleKeys();
  vi.stubGlobal('fetch', async (url: unknown) => {
    expect(String(url)).toBe(GOOGLE_KEYS_URL);
    return Response.json({ keys: [{ ...published, kid: 'k1' }] });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function idToken(claims: Record<string, unknown>, options: { key?: CryptoKey; header?: Record<string, unknown> } = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const signed = `${json(options.header ?? { alg: 'RS256', kid: 'k1' })}.${json({ iss: 'https://accounts.google.com', aud: CLIENT, iat: now, exp: now + 3600, email_verified: true, ...claims })}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', options.key ?? google.privateKey, new TextEncoder().encode(signed));
  return `${signed}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function visit(path: string, init: RequestInit = {}, using: AppEnv = on): Promise<Response> {
  const ctx = createExecutionContext();
  const headers = new Headers(init.headers);
  headers.set('cf-connecting-ip', randomTestIp());
  const res = await worker.fetch(new Request(new URL(path, ORIGIN), { redirect: 'manual', ...init, headers }), using as never, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

/** Chooses "Continue with Google": what Google is asked, and the cookie this browser holds. */
async function begin() {
  const res = await visit('/auth/google');
  const url = new URL(res.headers.get('Location')!);
  const cookie = res.headers.get('Set-Cookie')!;
  return { res, url, setCookie: cookie, cookie: cookie.split(';')[0]!, state: url.searchParams.get('state')!, nonce: url.searchParams.get('nonce')! };
}
const answer = (cookie: string, fields: Record<string, string>, using?: AppEnv) =>
  visit('/auth/google/callback', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://accounts.google.com', ...(cookie ? { Cookie: cookie } : {}) }, body: new URLSearchParams(fields).toString() }, using);
const accounts = async (email: string) => (await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE email = ?1').bind(email).first<{ n: number }>())!.n;
const gmail = () => uniqueEmail('jordan').replace(/@.*/, '@gmail.com');

describe('sign in with Google', () => {
  it('asks Google only for the address, tied to this browser', async () => {
    const { res, url, setCookie, state, nonce } = await begin();
    expect(res.status).toBe(303);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: CLIENT, scope: 'openid email', response_type: 'id_token', response_mode: 'form_post', redirect_uri: `${config(on).appOrigin}/auth/google/callback` });
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Secure/i);
    expect(setCookie).toMatch(/SameSite=None/i);
    // What Google sees does not give the cookie away.
    expect(state).not.toBe(nonce);
    expect(url.search).not.toContain(setCookie.split(';')[0]!.split('=')[1]!);
  });

  it('signs an existing person in to their own Witness', async () => {
    const email = gmail();
    await signIn(email);
    const { cookie, state, nonce } = await begin();
    const res = await answer(cookie, { state, id_token: await idToken({ email: email.toUpperCase(), nonce }) });
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe('/auth/continue');
    const session = /wit_session=[^;]+/.exec(res.headers.get('Set-Cookie')!)![0];
    expect((await (await visit('/api/v1/me', { headers: { Cookie: session } })).json()) as object).toMatchObject({ email });
    expect((await visit('/auth/continue')).headers.get('Location')).toBe('/app');
    const back = await visit('/auth/continue', { headers: { Cookie: `wit_oauth_return=${encodeURIComponent('/oauth/authorize?client_id=x')}` } });
    expect(back.headers.get('Location')).toBe('/oauth/authorize?client_id=x');
    const elsewhere = await visit('/auth/continue', { headers: { Cookie: `wit_oauth_return=${encodeURIComponent('https://evil.example')}` } });
    expect(elsewhere.headers.get('Location')).toBe('/app');
  });

  it('asks before it starts a new Witness, so a second Google account never opens an empty one', async () => {
    const email = gmail();
    const { cookie, state, nonce } = await begin();
    const page = await answer(cookie, { state, id_token: await idToken({ email, nonce }) });
    expect(page.status).toBe(200);
    expect(page.headers.get('Set-Cookie')).not.toContain('wit_session');
    const html = await page.text();
    expect(visibleText(html)).toContain('There is no Witness for j•••@gmail.com yet.');
    expect(await accounts(email)).toBe(0);
    const token = /name="token" value="([^"]+)"/.exec(html)![1]!;
    const started = await visit('/auth/callback', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: ORIGIN }, body: new URLSearchParams({ token, confirm: '1' }).toString() });
    expect(started.headers.get('Location')).toBe('/app/setup');
    expect(await accounts(email)).toBe(1);
  });

  it('keeps invite-only Witnesses invite-only', async () => {
    const email = gmail();
    const { cookie, state, nonce } = await begin();
    const res = await answer(cookie, { state, id_token: await idToken({ email, nonce }) }, { ...on, SIGNUPS: 'invite', ALLOWED_EMAILS: '' });
    expect(res.status).toBe(403);
    expect(await accounts(email)).toBe(0);
  });

  it('takes a work address only from the Google Workspace that runs it', async () => {
    const email = uniqueEmail('casey');
    await signIn(email);
    const domain = email.split('@')[1]!;
    for (const [hd, status] of [[undefined, 403], ['other.example', 403], [domain, 303]] as const) {
      const { cookie, state, nonce } = await begin();
      const res = await answer(cookie, { state, id_token: await idToken({ email, nonce, ...(hd ? { hd } : {}) }) });
      expect(res.status, String(hd)).toBe(status);
      expect((res.headers.get('Set-Cookie') ?? '').includes('wit_session'), String(hd)).toBe(status === 303);
    }
  });

  it.each<[string, (nonce: string, email: string) => Promise<string>]>([
    ['signed by someone else', (nonce, email) => idToken({ email, nonce }, { key: stranger.privateKey })],
    ['with a key Google does not have', (nonce, email) => idToken({ email, nonce }, { header: { alg: 'RS256', kid: 'k9' } })],
    ['with no signature asked for', async (nonce, email) => `${(await idToken({ email, nonce }, { header: { alg: 'none', kid: 'k1' } })).split('.').slice(0, 2).join('.')}.`],
    ['made for another site', (nonce, email) => idToken({ email, nonce, aud: 'other.apps.googleusercontent.com' })],
    ['from another issuer', (nonce, email) => idToken({ email, nonce, iss: 'https://accounts.example.com' })],
    ['made for another request', (_nonce, email) => idToken({ email, nonce: 'other' })],
    ['that has expired', (nonce, email) => idToken({ email, nonce, exp: Math.floor(Date.now() / 1000) - 1 })],
    ['from the future', (nonce, email) => idToken({ email, nonce, iat: Math.floor(Date.now() / 1000) + 3600 })],
    ['with an address nobody checked', (nonce, email) => idToken({ email, nonce, email_verified: false })],
    ['that is not a token', async () => 'nonsense'],
  ])('refuses a token %s', async (_name, make) => {
    const email = gmail();
    await signIn(email);
    const { cookie, state, nonce } = await begin();
    const res = await answer(cookie, { state, id_token: await make(nonce, email) });
    expect(res.status).toBe(400);
    expect(res.headers.get('Set-Cookie') ?? '').not.toContain('wit_session');
  });

  it('refuses an answer this browser did not ask for', async () => {
    const email = gmail();
    await signIn(email);
    const mine = await begin();
    const theirs = await begin();
    const token = await idToken({ email, nonce: theirs.nonce });
    expect((await answer('', { state: theirs.state, id_token: token })).status).toBe(400);
    expect((await answer(mine.cookie, { state: theirs.state, id_token: token })).status).toBe(400);
    expect((await answer(mine.cookie, { state: mine.state, id_token: token })).status).toBe(400);
  });

  it('goes back to the sign-in page after Cancel, and says so when Google cannot be reached', async () => {
    const first = await begin();
    expect((await answer(first.cookie, { state: first.state, error: 'access_denied' })).headers.get('Location')).toBe('/signin');
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    const { cookie, state, nonce } = await begin();
    const res = await answer(cookie, { state, id_token: await idToken({ email: gmail(), nonce }) });
    expect(res.status).toBe(502);
    expect(visibleText(await res.text())).toContain('You are not signed in.');
  });

  it('is off without a client id, and never serves something that is not one', async () => {
    const off = { ...on, GOOGLE_CLIENT_ID: '' };
    expect((await visit('/auth/google', {}, off)).headers.get('Location')).toBe('/signin');
    expect((await answer('wit_google=x', { id_token: 'x' }, off)).headers.get('Location')).toBe('/signin');
    expect(((await (await visit('/api/v1/config', {}, off)).json()) as object)).toMatchObject({ googleSignIn: false });
    expect(((await (await visit('/api/v1/config')).json()) as object)).toMatchObject({ googleSignIn: true });
    expect(() => config({ ...on, GOOGLE_CLIENT_ID: 'GOCSPX-not-a-client-id' })).toThrow(/GOOGLE_CLIENT_ID/);
  });
});
