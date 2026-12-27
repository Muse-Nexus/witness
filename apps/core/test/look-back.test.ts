/** Hold close, Look back, and the counts (SPEC §8). Fictional people only. */
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { LOOK_BACK_LIMIT, chooseLookBack, periodsOf, type LookBackRow } from '../src/look-back.js';
import { selectItem } from '../src/rhythm.js';
import { countUse } from '../src/store/usage.js';
import { asUser, call, signIn, uniqueEmail, type Session } from './helpers.js';

const utc = (y: number, m: number, d: number, h = 12) => Date.UTC(y, m - 1, d, h);
const row = (id: string, at: number, who: string | null = null, held: number | null = null): LookBackRow => ({ id, sender_key: who, occurred_at: at, held_at: held });

describe('choosing a month or a year', () => {
  it('starts with what is held close, then one from each person, in the order it happened', () => {
    const sam = Array.from({ length: 20 }, (_, i) => row(`sam-${i}`, utc(2026, 12, 1, i), 'sam'));
    const rows = [...sam, row('kai', utc(2026, 12, 10), 'kai'), row('held', utc(2026, 12, 20), 'sam', 5), row('note', utc(2026, 12, 22))];
    const chosen = chooseLookBack(rows, '2026-12', 'UTC');
    expect(chosen).toHaveLength(LOOK_BACK_LIMIT.month);
    expect(chosen).toEqual(expect.arrayContaining(['kai', 'held', 'note', 'sam-0']));
    expect(chosen.slice(-3)).toEqual(['kai', 'held', 'note']);
  });

  it('puts a late evening in the month the person was in, and leaves out other months', () => {
    const newYear = row('late', utc(2027, 1, 1, 5), 'a'); // still Dec 31 in Honolulu
    expect(chooseLookBack([newYear], '2026-12', 'Pacific/Honolulu')).toEqual(['late']);
    expect(chooseLookBack([newYear], '2026-12', 'UTC')).toEqual([]);
    expect(periodsOf([newYear, row('b', utc(2025, 3, 2))], 'UTC')).toEqual({ months: ['2027-01', '2025-03'], years: ['2027', '2025'] });
  });
});

it('emails bring what is held close first, and still never repeat it within 30 days', () => {
  const now = utc(2026, 12, 26);
  const item = (id: string, held: number | null, last: number | null = null) => ({ id, category: 'care', sender_key: id, occurred_at: null, created_at: held ? now : 0, last_delivered_at: last, delivered_count: last ? 1 : 0, held_at: held });
  expect(selectItem([item('older', null), item('held', 1)], null, now, 'UTC')).toBe('held');
  expect(selectItem([item('older', null), item('held', 1, now - 86_400_000)], null, now, 'UTC')).toBe('older');
});

const add = async (s: Session, quote: string, occurredAt?: number) =>
  (await (await call('/api/v1/items', asUser(s, { method: 'POST', body: { quote, fromName: 'Robin', ...(occurredAt ? { occurredAt } : {}) } }))).json()) as { id: string; held: boolean };
const counts = async (userId: string) =>
  Object.fromEntries((await env.DB.prepare('SELECT what, SUM(n) AS n FROM usage_days WHERE user_id = ?1 GROUP BY what').bind(userId).all<{ what: string; n: number }>()).results.map((r) => [r.what, r.n]));

describe('look back in the app', () => {
  it('shows the newest month, then any month or year asked for, and only their own things', async () => {
    const s = await signIn();
    const other = await signIn();
    await add(other, 'Not for this person.', utc(2026, 11, 3));
    const july = await add(s, 'You made the whole drive fun.', utc(2026, 7, 4));
    const november = await add(s, 'We saved you a seat.', utc(2026, 11, 26));
    await add(s, 'No date on this one.');
    const look = async (query = '') => (await (await call(`/api/v1/items/look-back${query}`, asUser(s))).json()) as { period: string; months: string[]; years: string[]; items: { id: string }[] };
    expect(await look()).toMatchObject({ period: '2026-11', months: ['2026-11', '2026-07'], years: ['2026'], items: [{ id: november.id }] });
    expect((await look('?period=2026')).items.map((i) => i.id)).toEqual([july.id, november.id]);
    expect((await call('/api/v1/items/look-back?period=2026-13', asUser(s))).status).toBe(400);
    expect((await call('/api/v1/items/look-back')).status).toBe(401);
  });

  it('counts one person once when their name was typed in by hand', async () => {
    const s = await signIn();
    for (let i = 0; i < 14; i += 1) await add(s, `Robin said this kind thing, number ${i}.`, utc(2026, 5, 1, i));
    const kai = (await (await call('/api/v1/items', asUser(s, { method: 'POST', body: { quote: 'Glad you came.', fromName: 'Kai', occurredAt: utc(2026, 5, 20) } }))).json()) as { id: string };
    const page = (await (await call('/api/v1/items/look-back?period=2026-05', asUser(s))).json()) as { items: { id: string }[] };
    expect(page.items).toHaveLength(LOOK_BACK_LIMIT.month);
    expect(page.items.at(-1)!.id).toBe(kai.id);
  });

  it('stays quick with a very large archive from one person', () => {
    const rows = Array.from({ length: 30_000 }, (_, i) => row(`r${i}`, utc(2026, 5, 1) + i, 'sam'));
    const started = performance.now();
    expect(chooseLookBack(rows, '2026', 'UTC')).toHaveLength(LOOK_BACK_LIMIT.year);
    expect(performance.now() - started).toBeLessThan(5000);
  });

  it('holds something close and lets it go', async () => {
    const s = await signIn();
    const { id, held } = await add(s, 'We saved you a seat.');
    expect(held).toBe(false);
    const set = async (value: boolean) => ((await (await call(`/api/v1/items/${id}`, asUser(s, { method: 'PATCH', body: { held: value } }))).json()) as { held: boolean }).held;
    expect(await set(true)).toBe(true);
    expect(await set(true)).toBe(true);
    expect(await set(false)).toBe(false);
    // Held once, whatever the second press did.
    expect((await counts(s.userId)).held).toBe(1);
  });
});

describe('the counts', () => {
  it('hold numbers only: a day and an action, never words, names or ids', async () => {
    const s = await signIn();
    const { id } = await add(s, 'We saved you a seat.');
    await call('/api/v1/me', asUser(s));
    await env.DB.prepare(`UPDATE items SET status = 'maybe', reasons = '[{"rule":"model:closer_look","weight":0.8}]' WHERE id = ?1`).bind(id).run();
    await call(`/api/v1/items/${id}`, asUser(s, { method: 'PATCH', body: { status: 'saved' } }));
    await env.DB.prepare(`UPDATE items SET status = 'maybe', reasons = '[]' WHERE id = ?1`).bind(id).run();
    await call(`/api/v1/items/${id}`, asUser(s, { method: 'DELETE' }));
    expect(await counts(s.userId)).toMatchObject({ closer_kept: 1, maybe_removed: 1, opened: expect.any(Number) });
    const rows = (await env.DB.prepare('SELECT * FROM usage_days WHERE user_id = ?1').bind(s.userId).all()).results;
    for (const r of rows) {
      expect(Object.keys(r).sort()).toEqual(['day', 'n', 'user_id', 'what']);
      expect(r.day).toMatch(/^\d{4}-\d\d-\d\d$/);
    }
  });

  it('go with the account, which leaves only that somebody left', async () => {
    const s = await signIn(uniqueEmail('leaver'));
    await call('/api/v1/me', asUser(s));
    const left = async () => (await counts('')).left_first_week ?? 0;
    const before = await left();
    expect((await call('/api/v1/account', asUser(s, { method: 'DELETE' }))).status).toBe(200);
    expect(await counts(s.userId)).toEqual({});
    expect(await left()).toBe(before + 1);
    // Nothing is counted for an account that is gone.
    await countUse(env.DB, s.userId, 'opened', Date.now());
    expect(await counts(s.userId)).toEqual({});
  });
});
