/** Good things the person tells an assistant (SPEC §9, witness_told). Fictional people only. */
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { ownWordsDecision } from '../src/own-words.js';
import { attribution } from '../src/templates/brand.js';
import { TOLD_PER_DAY } from '../src/told.js';
import { asUser, call, createToken, signIn, withBearer, type Session } from './helpers.js';

const WIN = 'I finally finished the shed, after three summers.';
const KIND = 'I am so proud of you for finishing that course. You worked so hard for it.';

async function rpc(token: string, method: string, params: unknown = {}) {
  const res = await call('/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  return ((await res.json()) as { result: { tools: { name: string }[]; isError?: boolean; structuredContent?: Record<string, unknown>; content: { text: string }[] } }).result;
}
const told = (token: string, args: Record<string, unknown>) => rpc(token, 'tools/call', { name: 'witness_told', arguments: args });
interface Item { id: string; quote: string; sourceLabel: string; fromName: string | null; own: boolean; occurredAt: number | null }
const list = async (s: Session, status: 'saved' | 'maybe') =>
  ((await (await call(`/api/v1/items?status=${status}`, asUser(s))).json()) as { items: Item[] }).items;

describe('witness_told', () => {
  it('is off for a new key, and one switch turns it on without touching the others', async () => {
    const s = await signIn();
    const key = (await (await call('/api/v1/tokens', asUser(s, { method: 'POST', body: { kind: 'agent', label: 'Helper' } }))).json()) as { id: string; token: string; scopes: string[] };
    expect(key.scopes).not.toContain('told');
    expect((await told(key.token, { words: WIN, whose: 'mine' })).content[0]!.text).toMatch(/not found/i);
    const patch = async (body: unknown) => call(`/api/v1/tokens/${key.id}`, asUser(s, { method: 'PATCH', body }));
    await patch({ gather: ['notes'] });
    expect(((await (await patch({ told: true })).json()) as { scopes: string[] }).scopes).toEqual([...key.scopes, 'told', 'gather:notes']);
    expect(((await (await patch({ gather: [] })).json()) as { scopes: string[] }).scopes).toEqual([...key.scopes, 'told']);
    expect((await rpc(key.token, 'tools/list')).tools.map((t) => t.name)).toContain('witness_told');
    expect(((await (await patch({ told: false })).json()) as { scopes: string[] }).scopes).toEqual(key.scopes);
    expect((await patch({})).status).toBe(400);
    expect((await call(`/api/v1/tokens/${key.id}`, withBearer(key.token, { method: 'PATCH', body: { told: true } }))).status).toBe(403);
  });

  it("keeps the person's own words whole, as theirs, dated the day they said it", async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['told'], 'Helper');
    await told(token, { words: `  ${WIN} `, whose: 'mine' });
    const [item] = await list(s, 'saved');
    expect(item).toMatchObject({ quote: WIN, own: true, fromName: null, sourceLabel: 'Told to Helper' });
    expect(item!.occurredAt).not.toBeNull();
    // Nobody else can be named as the one who said it.
    expect((await call(`/api/v1/items/${item!.id}`, asUser(s, { method: 'PATCH', body: { fromName: 'Robin' } }))).status).toBe(400);
    expect((await told(token, { words: WIN, whose: 'mine', fromName: 'Robin' })).isError).toBe(true);
  });

  it("keeps someone else's kind words as theirs, and answers every call the same", async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['told'], 'Helper');
    const kind = await told(token, { words: KIND, whose: 'theirs', fromName: 'Robin' });
    const hard = await told(token, { words: 'I finished it but I still feel worthless.', whose: 'mine' });
    const harm = await told(token, { words: 'I want to die.', whose: 'mine' });
    expect(kind.structuredContent).toEqual(hard.structuredContent);
    expect(kind.structuredContent).toEqual(harm.structuredContent);
    expect(await list(s, 'saved')).toMatchObject([{ quote: KIND, own: false, fromName: 'Robin' }]);
    expect((await list(s, 'maybe')).map((i) => i.quote)).toEqual(['I finished it but I still feel worthless.']);
  });

  it('adds nothing twice, and never takes their words for the same words from someone else', async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['told', 'add']);
    await told(token, { words: WIN, whose: 'mine' });
    await told(token, { words: WIN, whose: 'mine' });
    await rpc(token, 'tools/call', { name: 'witness_add', arguments: { quote: WIN, sourceLabel: 'Letter' } });
    expect((await list(s, 'saved')).map((i) => i.own)).toEqual([true]);
    expect((await list(s, 'maybe')).map((i) => i.own)).toEqual([false]);
  });

  it('is shown to an assistant as their own words, after a yes', async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['told', 'offer', 'reveal']);
    await told(token, { words: WIN, whose: 'mine' });
    const offer = await rpc(token, 'tools/call', { name: 'witness_offer', arguments: {} });
    expect(offer.structuredContent!.suggestedAsk).not.toMatch(/someone/);
    const shown = await rpc(token, 'tools/call', { name: 'witness_reveal', arguments: { offerId: offer.structuredContent!.offerId, userSaidYes: true } });
    expect(shown.structuredContent).toMatchObject({ quote: WIN, own: true });
    expect(shown.structuredContent!.attribution).toMatch(/^You said · /);
  });

  it('stops after a day of many', async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['told']);
    await told(token, { words: WIN, whose: 'mine' });
    await env.DB.prepare('UPDATE rate_limits SET count = ?1').bind(TOLD_PER_DAY).run();
    expect((await told(token, { words: 'I got the job.', whose: 'mine' })).isError).toBe(true);
  });
});

describe('POST /api/v1/told', () => {
  const send = (token: string, body: unknown) => call('/api/v1/told', withBearer(token, { method: 'POST', body }));

  it("keeps the person's own words with the same rules, switch and answer as the tool", async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['add', 'told'], 'Helper');
    const at = Date.UTC(2026, 10, 2, 12);
    const kept = await send(token, { words: WIN, occurredAt: at, sourceRef: 'ref-1' });
    const hard = await send(token, { words: 'I finished it but I still feel worthless.' });
    const harm = await send(token, { words: 'I want to die.' });
    expect([kept.status, hard.status, harm.status]).toEqual([202, 202, 202]);
    const answer = await kept.json();
    expect(answer).toEqual({ status: 'accepted' });
    expect(await hard.json()).toEqual(answer);
    expect(await harm.json()).toEqual(answer);
    expect(await list(s, 'saved')).toMatchObject([{ quote: WIN, own: true, fromName: null, sourceLabel: 'Told to Helper', occurredAt: at }]);
    expect((await list(s, 'maybe')).map((i) => i.quote)).toEqual(['I finished it but I still feel worthless.']);
    // Sent again under the same id, or by the tool: nothing new.
    await send(token, { words: WIN, occurredAt: at, sourceRef: 'ref-1' });
    expect(await list(s, 'saved')).toHaveLength(1);
  });

  it('needs the switch: a key that may only add is refused, and so are a device and a session', async () => {
    const s = await signIn();
    expect((await send(await createToken(s, 'agent', ['add']), { words: WIN })).status).toBe(403);
    expect((await send(await createToken(s, 'device', ['capture']), { words: WIN })).status).toBe(403);
    expect((await call('/api/v1/told', asUser(s, { method: 'POST', body: { words: WIN } }))).status).toBe(403);
    expect((await call('/api/v1/told', { method: 'POST', body: '{}' })).status).toBe(401);
    expect(await list(s, 'saved')).toEqual([]);
    expect(await list(s, 'maybe')).toEqual([]);
  });

  it("refuses a name, empty words and too many words, and shares the tool's daily limit", async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['told']);
    expect((await send(token, { words: WIN, fromName: 'Robin' })).status).toBe(400);
    expect((await send(token, { words: '  ' })).status).toBe(400);
    expect((await send(token, { words: 'I did it. '.repeat(101) })).status).toBe(400);
    await told(token, { words: WIN, whose: 'mine' });
    await env.DB.prepare('UPDATE rate_limits SET count = ?1').bind(TOLD_PER_DAY).run();
    expect((await send(token, { words: 'I got the job.' })).status).toBe(429);
  });
});

describe('attribution', () => {
  it('says "You said" in an email, never a name or "Someone"', () => {
    const at = Date.UTC(2026, 10, 2, 20);
    expect(attribution({ fromName: null, own: true, occurredAt: at, sourceLabel: 'Told to Helper', timeZone: 'UTC' })).toBe('You said · November 2, 2026 · Told to Helper');
    expect(attribution({ fromName: 'Dana', occurredAt: at, sourceLabel: 'Email', timeZone: 'UTC' })).toBe('— Dana · November 2, 2026 · Email');
  });
});

describe('ownWordsDecision', () => {
  it.each([
    ['I got the job.', 'saved'],
    ['We laughed all day at the beach with my daughter.', 'saved'],
    ['Sam finished the shed.', 'maybe'], // an assistant's sentence, not theirs
    ['You finished the shed.', 'maybe'],
    ['Conseguí el trabajo.', 'maybe'], // a language these rules cannot read
    ['I paid it off but nobody cares.', 'maybe'],
    ['Goodbye everyone, I finished my last thing.', 'maybe'],
    ['I lost ten pounds.', 'maybe'],
    ['I took my pills, all of them.', 'maybe'],
    ['I finished, and I don’t want to be here.', 'excluded'],
    ['I hurt myself, then I finished it.', 'excluded'],
    ['I tried to end my life last year and I am still here.', 'excluded'],
  ])('%s → %s', (text, decision) => expect(ownWordsDecision(text)).toBe(decision));
});
