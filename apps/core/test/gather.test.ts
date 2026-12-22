/** Assistants gathering on their own (SPEC §9), transcripts, and the import page's captures. Fictional people only. */
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { GATHER_CALLS_PER_DAY } from '../src/mcp.js';
import { asUser, call, createToken, signIn, withBearer, type Session } from './helpers.js';

const KIND = 'I am so proud of you for finishing that course. You worked so hard for it.';

async function rpc(token: string, method: string, params: unknown = {}) {
  const res = await call('/mcp', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  return ((await res.json()) as { result: { tools: { name: string; description: string }[]; isError?: boolean; structuredContent?: Record<string, unknown>; content: { text: string }[] } }).result;
}
const gather = (token: string, source: string, things: Record<string, unknown>[]) =>
  rpc(token, 'tools/call', { name: 'witness_gather', arguments: { source, things } });
const thing = (over: Record<string, unknown> = {}) => ({ quote: KIND, fromName: 'Robin', sourceLabel: 'Zoom', sourceRef: crypto.randomUUID(), ...over });

interface Item { quote: string; sourceLabel: string; fromName: string | null; status: string }
const list = async (s: Session, status: 'saved' | 'maybe') =>
  ((await (await call(`/api/v1/items?status=${status}`, asUser(s))).json()) as { items: Item[] }).items;

describe('witness_gather', () => {
  it('is off for a new key, and lists only the sources that are on', async () => {
    const s = await signIn();
    const plain = await createToken(s, 'agent');
    expect((await rpc(plain, 'tools/list')).tools.map((t) => t.name)).not.toContain('witness_gather');

    const token = await createToken(s, 'agent', ['gather:meetings', 'gather:chats']);
    const tool = (await rpc(token, 'tools/list')).tools.find((t) => t.name === 'witness_gather')!;
    expect(tool.description).toContain('meeting transcripts');
    expect(tool.description).not.toContain('social media');
    expect(tool.description).toContain('never a summary');
    const refused = await gather(token, 'social', [thing()]);
    expect(refused.isError).toBe(true);
    expect(await list(s, 'maybe')).toEqual([]);
  });

  it('puts what it finds in maybe, never saved, and says who found it', async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['gather:chats', 'gather:meetings'], 'Laptop helper');
    await gather(token, 'chats', [thing({ sourceLabel: 'WhatsApp' })]);
    await gather(token, 'meetings', [thing({ quote: 'Thank you for staying late to help me. I could not have done it without you.' })]);
    expect(await list(s, 'saved')).toEqual([]);
    expect((await list(s, 'maybe')).map((i) => i.sourceLabel).sort()).toEqual([
      'WhatsApp · Found by Laptop helper',
      'Zoom · Found by Laptop helper · Written down from speech',
    ]);
  });

  it('drops what is not kind, unlike something the person handed over, and answers the same', async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['gather:chats']);
    const dull = await gather(token, 'chats', [thing({ quote: 'The meeting moved to three.' })]);
    const kind = await gather(token, 'chats', [thing()]);
    expect(dull.structuredContent).toEqual(kind.structuredContent);
    expect(kind.structuredContent!.status).toBe('accepted');
    expect(await list(s, 'maybe')).toHaveLength(1);
  });

  it('never adds the same message twice', async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['gather:chats']);
    const one = thing();
    await gather(token, 'chats', [one]);
    await gather(token, 'chats', [one, one]);
    expect(await list(s, 'maybe')).toHaveLength(1);
  });

  it('changes nothing when any part of a call is not valid', async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['gather:chats']);
    expect((await gather(token, 'chats', [thing(), thing({ occurredAt: 'last spring' })])).isError).toBe(true);
    expect((await gather(token, 'chats', Array.from({ length: 11 }, () => thing()))).isError).toBe(true);
    expect((await gather(token, 'chats', [thing({ sourceRef: '' })])).isError).toBe(true);
    expect(await list(s, 'maybe')).toEqual([]);
  });

  it('stops for the day at its limit', async () => {
    const s = await signIn();
    const token = await createToken(s, 'agent', ['gather:chats']);
    await gather(token, 'chats', [thing({ quote: 'See you at noon.' })]);
    await env.DB.prepare('UPDATE rate_limits SET count = ?1 WHERE count = 1').bind(GATHER_CALLS_PER_DAY).run();
    const refused = await gather(token, 'chats', [thing()]);
    expect(refused.content[0]!.text).toContain('enough looking for today');
    expect(await list(s, 'maybe')).toEqual([]);
  });

  it('can be switched per source later, for assistant keys only, and nothing else changes', async () => {
    const s = await signIn();
    const agent = await createToken(s, 'agent');
    await createToken(s, 'device', undefined, 'Phone');
    const { tokens } = (await (await call('/api/v1/tokens', asUser(s))).json()) as { tokens: { id: string; kind: string; scopes: string[] }[] };
    const key = tokens.find((t) => t.kind === 'agent')!;
    const device = tokens.find((t) => t.kind === 'device')!;
    const patch = (id: string, body: unknown) => call(`/api/v1/tokens/${id}`, asUser(s, { method: 'PATCH', body }));

    const on = (await (await patch(key.id, { gather: ['social', 'meetings'] })).json()) as { scopes: string[] };
    expect(on.scopes).toEqual([...key.scopes, 'gather:social', 'gather:meetings']);
    expect((await rpc(agent, 'tools/list')).tools.map((t) => t.name)).toContain('witness_gather');
    const off = (await (await patch(key.id, { gather: [] })).json()) as { scopes: string[] };
    expect(off.scopes).toEqual(key.scopes);
    expect((await gather(agent, 'social', [thing()])).content[0]!.text).toMatch(/not found/i);

    expect((await patch(device.id, { gather: ['social'] })).status).toBe(404);
    expect((await patch(key.id, { gather: ['bank'] })).status).toBe(400);
    expect((await patch(key.id, { gather: [], scopes: ['search'] })).status).toBe(400);
    const other = await signIn();
    expect((await call(`/api/v1/tokens/${key.id}`, asUser(other, { method: 'PATCH', body: { gather: ['social'] } }))).status).toBe(404);
    expect((await call(`/api/v1/tokens/${key.id}`, withBearer(agent, { method: 'PATCH', body: { gather: ['social'] } }))).status).toBe(403);
  });
});

describe('transcripts and imports', () => {
  const send = (s: Session, body: Record<string, unknown>) => call('/api/v1/capture', asUser(s, { method: 'POST', body }));
  const base = () => ({ sourceType: 'import', sourceLabel: 'WhatsApp', fromName: 'Robin', sourceRef: crypto.randomUUID() });
  const UNSURE = 'Not sure I ever said it, but thanks for being there.';

  it('waits in maybe when a device sends speech, and says how the words were made', async () => {
    const s = await signIn();
    const device = await createToken(s, 'device');
    const res = await call('/api/v1/capture', withBearer(device, { method: 'POST', body: { ...base(), sourceLabel: 'Voice memo', text: KIND, transcribed: true } }));
    expect(((await res.json()) as Item).status).toBe('maybe');
    expect((await list(s, 'maybe'))[0]!.sourceLabel).toBe('Voice memo · Written down from speech');
  });

  it('keeps what the person was shown and chose, sure or not, and still nothing the rules exclude', async () => {
    const s = await signIn();
    expect(((await (await send(s, { ...base(), text: UNSURE })).json()) as Item).status).toBe('maybe');
    expect(((await (await send(s, { ...base(), text: UNSURE, reviewed: true, fromName: 'Sam' })).json()) as Item).status).toBe('saved');
    expect(((await (await send(s, { ...base(), text: KIND, transcribed: true, reviewed: true })).json()) as Item).status).toBe('saved');
    expect(((await (await send(s, { ...base(), text: 'See you at noon.', reviewed: true })).json()) as Item).status).toBe('excluded');
    expect((await list(s, 'saved')).map((i) => i.sourceLabel)).toContain('WhatsApp · Written down from speech');
  });

  it('lets only the person say they reviewed something', async () => {
    const s = await signIn();
    for (const kind of ['device', 'agent'] as const) {
      const token = await createToken(s, kind);
      const res = await call('/api/v1/capture', withBearer(token, { method: 'POST', body: { ...base(), text: UNSURE, reviewed: true } }));
      expect(res.status).toBe(400);
    }
    expect((await send(s, { ...base(), sourceType: 'text', text: UNSURE, reviewed: true })).status).toBe(400);
  });
});
