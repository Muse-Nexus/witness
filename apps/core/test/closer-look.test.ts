/** The closer look for everyday kindness (SPEC §6, stage 4). Fictional people only. */
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { CLOSER_LOOKS_PER_DAY, capture, type CaptureInput } from '../src/capture.js';
import { config } from '../src/env.js';
import worker from '../src/index.js';
import { updateUser } from '../src/store/users.js';
import { ORIGIN, PNG_1X1, asUser, call, createToken, keyring, signIn, testEnv, withBearer, type Session } from './helpers.js';

const PLATE = 'Saved you a plate, it is in the oven.';
const text = (words = PLATE, extra: Partial<CaptureInput> = {}): CaptureInput => ({ sourceType: 'text', text: words, fromName: 'Robin', fromHandle: '+15555550120', threadKind: 'direct', ...extra });

/** A judge that calls everything it reads a kindness, and remembers what it read. */
function setup(session: Session, now = Date.now()) {
  const read: string[] = [];
  const judge = {
    judge: async (c: { text: string }) => {
      read.push(c.text);
      return { isEvidence: true, directedAtRecipient: true, category: 'care' as const, quote: c.text, confidence: 1 };
    },
  };
  const deps = { env: testEnv, cfg: config(testEnv), keyring: keyring(), now, judge };
  return { read, keep: (input: CaptureInput) => capture(deps, session.userId, input) };
}
const turn = (s: Session, on: boolean, now = Date.now()) => updateUser(testEnv.DB, s.userId, { closerLookSince: on ? now : null });

describe('the closer look', () => {
  it('reads nothing until the person turns it on, and nothing after they turn it off', async () => {
    const s = await signIn();
    const { read, keep } = setup(s);
    expect((await keep(text())).status).toBe('excluded');
    await turn(s, true);
    expect((await keep(text())).status).toBe('maybe');
    await turn(s, false);
    expect((await keep(text('Left the porch light on for you tonight.'))).status).toBe('excluded');
    expect(read).toEqual([PLATE]);
  });

  it('keeps the exact words in Maybe, never saved and never emailed', async () => {
    const s = await signIn();
    await turn(s, true);
    await setup(s).keep(text(`${PLATE} Door is open.`));
    const items = async (status: string) => ((await (await call(`/api/v1/items?status=${status}`, asUser(s))).json()) as { items: { quote: string; fromName: string }[] }).items;
    expect(await items('saved')).toEqual([]);
    expect(await items('maybe')).toMatchObject([{ quote: `${PLATE} Door is open.`, fromName: 'Robin' }]);
    const sent = await call('/api/v1/rhythm/send-now', asUser(s, { method: 'POST' }));
    expect(await sent.json()).toEqual({ sent: false, reason: 'nothing_qualifies' });
  });

  it('never reads groups, transcripts, screenshots, pictures or chats the person brought in', async () => {
    const s = await signIn();
    await turn(s, true);
    const { read, keep } = setup(s);
    const image = { bytes: PNG_1X1, type: 'image/png' as const };
    await keep(text('Saved you a plate, group one.', { threadKind: 'group' }));
    await keep(text('Saved you a plate, spoken one.', { transcribed: true }));
    await keep(text('Saved you a plate, chat one.', { reviewed: true }));
    await keep(text('Saved you a plate, screen one.', { textFromImage: true, image }));
    await keep(text('Saved you a plate, caption one.', { image }));
    expect(read).toEqual([]);
  });

  it('stops at the daily limit and starts again the next day', async () => {
    const s = await signIn();
    const noon = Date.UTC(2026, 5, 1, 12);
    await turn(s, true, noon);
    const { read, keep } = setup(s, noon);
    for (let i = 0; i < CLOSER_LOOKS_PER_DAY; i += 1) await keep(text(`Saved you a plate, number ${i}.`));
    expect(read).toHaveLength(CLOSER_LOOKS_PER_DAY);
    expect((await keep(text('Saved you one more plate tonight.'))).status).toBe('excluded');
    expect(read).toHaveLength(CLOSER_LOOKS_PER_DAY);
    expect((await setup(s, noon + 24 * 3_600_000).keep(text('Saved you one more plate tonight.'))).status).toBe('maybe');
  });

  it('is a setting of the person, and a collector is told since when', async () => {
    const s = await signIn();
    const device = await createToken(s, 'device', ['capture', 'status']);
    const on = { ...testEnv, WITNESS_JUDGE: 'anthropic', ANTHROPIC_API_KEY: 'sk-test-not-real' };
    const ask = async (path: string, init: RequestInit, env = on) => {
      const ctx = createExecutionContext();
      const res = await worker.fetch(new Request(new URL(path, ORIGIN), init), env, ctx);
      await waitOnExecutionContext(ctx);
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    };
    const set = (closerLook: boolean, env = on) => ask('/api/v1/me', asUser(s, { method: 'PATCH', body: { closerLook } }), env);
    const since = async (env = on) => (await ask('/api/v1/status', withBearer(device), env)).body.closerLookSince;

    expect((await ask('/api/v1/me', asUser(s))).body.closerLook).toBe(false);
    expect(await since()).toBeNull();
    // Nothing to look with: this Witness has no AI check.
    expect((await set(true, testEnv as typeof on)).status).toBe(400);
    const before = Date.now();
    expect((await set(true)).body.closerLook).toBe(true);
    const first = await since();
    expect(first).toBeGreaterThanOrEqual(before);
    // Turning it on again does not move the date, and with no AI check a collector hears "off".
    await set(true);
    expect(await since()).toBe(first);
    expect(await since(testEnv as typeof on)).toBeNull();
    expect((await set(false)).body.closerLook).toBe(false);
    expect(await since()).toBeNull();
    // A device cannot turn it on.
    expect((await ask('/api/v1/me', withBearer(device, { method: 'PATCH', body: { closerLook: true } }))).status).toBeGreaterThanOrEqual(401);
  });
});
