/** Social Fanout (SPEC §8, "Social media"). Every name and message is fictional. */
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { config } from '../src/env.js';
import { LOOK_BACK_KEEP, connectSocialFanout, socialCapture, verifySignature } from '../src/social-fanout.js';
import { findSocialLink, getSocialLink } from '../src/store/social.js';
import { asUser, call, keyring, signIn, testEnv, type Session } from './helpers.js';

const SECRET = 'whsec_synthetic_test_secret';
const KEY = 'sf_synthetic_test_key';
const KIND = 'Thank you for everything you did for me this year. You changed how I see myself.';

const comment = (over: Record<string, unknown> = {}) => ({
  id: 'evt-row-1',
  provider: 'instagram_comments',
  platform: 'instagram',
  eventType: 'comment',
  externalId: `ig-${crypto.randomUUID()}`,
  authorName: 'robin_example',
  text: KIND,
  receivedAt: '2026-12-01T10:00:00.000Z',
  ...over,
});

async function sign(body: string, secret = SECRET, at = Date.now()): Promise<string> {
  const t = Math.floor(at / 1000);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${body}`)));
  return `t=${t},v1=${[...mac].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** A stand-in for Social Fanout that records what it was asked. */
function fanout(events: unknown[] = [], over: { inbox?: number; webhooks?: number } = {}) {
  return vi.fn(async (url: string, _init: RequestInit) =>
    url.includes('/v1/inbox')
      ? Response.json({ ok: true, events }, { status: over.inbox ?? 200 })
      : Response.json({ ok: true, webhook: { id: 'wh_1' }, secret: SECRET }, { status: over.webhooks ?? 201 }),
  );
}

const deps = () => ({ env: testEnv, cfg: config(testEnv), keyring: keyring(), now: Date.now() });

async function connect(session: Session, fetcher = fanout(), lookBack = false): Promise<string> {
  await connectSocialFanout(deps(), session.userId, { apiKey: KEY, lookBack }, fetcher);
  return (await getSocialLink(env.DB, session.userId))!.id;
}

async function deliver(id: string, event: unknown, header?: string): Promise<Response> {
  const body = JSON.stringify(event);
  return call(`/api/v1/hooks/social-fanout/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'socialfanout-signature': header ?? (await sign(body)) },
    body,
  });
}

interface Listed { items: { quote: string; fromName: string | null; sourceLabel: string; occurredAt: number | null; canBlockSender: boolean; id: string }[] }
const list = async (s: Session, status: 'saved' | 'maybe') =>
  ((await (await call(`/api/v1/items?status=${status}`, asUser(s))).json()) as Listed).items;

describe('Social Fanout', () => {
  let ana: Session;
  beforeAll(async () => {
    ana = await signIn();
  });

  it('keeps the signing secret encrypted, and never the key', async () => {
    const fetcher = fanout();
    const id = await connect(ana, fetcher);
    const row = await findSocialLink(env.DB, id);
    expect(JSON.stringify(row)).not.toContain(SECRET);
    for (const table of ['social_links', 'tokens', 'inbound_events']) {
      expect(JSON.stringify((await env.DB.prepare(`SELECT * FROM ${table}`).all()).results)).not.toContain(KEY);
    }
    const [url, init] = fetcher.mock.calls[1]!;
    expect(url).toBe('https://socialfanout.com/v1/webhooks');
    expect(init.redirect).toBe('manual');
    expect(JSON.parse(init.body as string)).toEqual({
      url: `http://localhost:8787/api/v1/hooks/social-fanout/${id}`,
      events: ['comment.received', 'message.received'],
    });
  });

  it('puts a signed kind comment in maybe, word for word, however sure the rules are', async () => {
    const s = await signIn();
    const id = await connect(s);
    expect((await deliver(id, { type: 'comment.received', data: comment() })).status).toBe(200);
    expect((await deliver(id, { type: 'message.received', data: comment({ platform: 'facebook', eventType: 'message', authorName: 'Sam Example' }) })).status).toBe(200);
    expect(await list(s, 'saved')).toEqual([]);
    const maybe = await list(s, 'maybe');
    expect(maybe.map((i) => i.sourceLabel).sort()).toEqual(['Facebook message', 'Instagram comment']);
    for (const item of maybe) {
      expect(KIND).toContain(item.quote);
      expect(item.canBlockSender).toBe(true);
      expect(item.occurredAt).toBe(Date.parse('2026-12-01T10:00:00.000Z'));
    }
  });

  it('writes nothing for what the rules exclude, and answers the same', async () => {
    const s = await signIn();
    const id = await connect(s);
    const kept = await deliver(id, { type: 'comment.received', data: comment() });
    const dropped = await deliver(id, { type: 'comment.received', data: comment({ text: 'What time do you open on Sunday' }) });
    expect(await dropped.text()).toBe(await kept.text());
    expect(dropped.status).toBe(kept.status);
    const events = await env.DB.prepare('SELECT outcome FROM inbound_events WHERE user_id = ?1').bind(s.userId).all();
    expect(events.results).toHaveLength(1);
  });

  it('adds a repeated delivery once', async () => {
    const s = await signIn();
    const id = await connect(s);
    const event = { type: 'comment.received', data: comment() };
    await deliver(id, event);
    await deliver(id, event);
    expect(await list(s, 'maybe')).toHaveLength(1);
  });

  it('refuses a wrong, missing, altered or old signature, and an unknown address', async () => {
    const s = await signIn();
    const id = await connect(s);
    const event = { type: 'comment.received', data: comment() };
    const body = JSON.stringify(event);
    expect((await deliver(id, event, await sign(body, 'whsec_other'))).status).toBe(401);
    expect((await deliver(id, event, '')).status).toBe(401);
    expect((await deliver(id, event, await sign(`${body} `))).status).toBe(401);
    expect((await deliver(id, event, await sign(body, SECRET, Date.now() - 6 * 60_000))).status).toBe(401);
    expect((await deliver(crypto.randomUUID(), event)).status).toBe(404);
    expect(await list(s, 'maybe')).toEqual([]);
    expect(await verifySignature(SECRET, await sign(body), body, Date.now())).toBe(true);
  });

  it('honors "never save from this sender" by name on that network', async () => {
    const s = await signIn();
    const id = await connect(s);
    await deliver(id, { type: 'comment.received', data: comment() });
    const [item] = await list(s, 'maybe');
    expect((await call(`/api/v1/items/${item!.id}/block-sender`, asUser(s, { method: 'POST' }))).status).toBe(200);
    await deliver(id, { type: 'comment.received', data: comment() });
    expect(await list(s, 'maybe')).toEqual([]);
    await deliver(id, { type: 'comment.received', data: comment({ platform: 'tiktok' }) });
    expect(await list(s, 'maybe')).toHaveLength(1);
  });

  it('looks back only when asked, and stops at a limit', async () => {
    const many = Array.from({ length: LOOK_BACK_KEEP + 5 }, (_, i) => comment({ text: `${KIND} Number ${i}.` }));
    const s = await signIn();
    await connect(s, fanout(many));
    expect(await list(s, 'maybe')).toEqual([]);
    await connect(s, fanout(many), true);
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM items WHERE user_id = ?1 AND status = 'maybe'").bind(s.userId).first<{ n: number }>();
    expect(row!.n).toBe(LOOK_BACK_KEEP);
  });

  it('connects nothing when the key is refused, the plan has no inbox, or Social Fanout is down', async () => {
    const s = await signIn();
    await expect(connect(s, fanout([], { inbox: 401 }))).rejects.toThrow(/did not accept that key/);
    await expect(connect(s, fanout([], { inbox: 402 }))).rejects.toThrow(/Pro plan/);
    await expect(connect(s, fanout([], { webhooks: 500 }))).rejects.toThrow(/could not be reached/);
    await expect(connect(s, vi.fn(async () => Promise.reject(new Error('down'))))).rejects.toThrow(/could not be reached/);
    expect(await getSocialLink(env.DB, s.userId)).toBeNull();
  });

  it('stops at once when disconnected, replaced or when the account is deleted', async () => {
    const s = await signIn();
    const event = { type: 'comment.received', data: comment() };
    const first = await connect(s);
    const second = await connect(s);
    expect((await deliver(first, event)).status).toBe(404);
    expect((await deliver(second, event)).status).toBe(200);
    expect((await call('/api/v1/social', asUser(s))).status).toBe(200);
    expect(await (await call('/api/v1/social', asUser(s, { method: 'DELETE' }))).json()).toEqual({ connection: null });
    expect((await deliver(second, event)).status).toBe(404);

    const third = await connect(s);
    const exported = await (await call('/api/v1/export', asUser(s))).text();
    expect(JSON.parse(exported).socialFanout.connectedAt).toBeGreaterThan(0);
    expect(exported).not.toContain(SECRET);
    await call('/api/v1/account', asUser(s, { method: 'DELETE' }));
    expect((await deliver(third, event)).status).toBe(404);
  });

  it('needs a signed-in person to connect', async () => {
    expect((await call('/api/v1/social')).status).toBe(401);
    expect((await call('/api/v1/social', { method: 'POST', body: '{}' })).status).toBe(401);
  });

  it('ignores events with no words, and never guesses a name or a network', () => {
    expect(socialCapture(comment({ text: '   ' }))).toBeNull();
    expect(socialCapture(comment({ externalId: undefined }))).toBeNull();
    expect(socialCapture(null)).toBeNull();
    const unknown = socialCapture(comment({ platform: 'constructor', authorName: undefined, receivedAt: 'soon' }))!;
    expect(unknown.sourceLabel).toBe('Social media comment');
    expect([unknown.fromName, unknown.fromHandle, unknown.occurredAt]).toEqual([null, null, null]);
  });
});
