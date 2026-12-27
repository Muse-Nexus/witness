/** The picture that came with a text, added by the Mac once the words are kept. Fictional people only. */
import { describe, expect, it } from 'vitest';
import { PNG_1X1, asUser, call, createToken, signIn, testEnv as env, withBearer, type Session } from './helpers.js';

const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

const picture = { base64: base64(PNG_1X1), mediaType: 'image/png' };
const text = (words: string) => ({ sourceType: 'text', text: words, fromHandle: '+15555550120', threadKind: 'direct', sourceRef: words });

async function setup(session?: Session) {
  const s = session ?? (await signIn());
  const device = await createToken(s, 'device', ['capture', 'status']);
  const send = async (words: string) => (await (await call('/api/v1/capture', withBearer(device, { method: 'POST', body: text(words) }))).json()) as { status: string; id?: string };
  const add = (id: string, token = device, body: unknown = picture) => call(`/api/v1/capture/${id}/picture`, withBearer(token, { method: 'PUT', body }));
  const item = async (id: string) => {
    for (const status of ['saved', 'maybe']) {
      const { items } = (await (await call(`/api/v1/items?status=${status}`, asUser(s))).json()) as { items: { id: string; mediaType: string | null; kind: string; quote: string }[] };
      const found = items.find((i) => i.id === id);
      if (found) return found;
    }
    return undefined;
  };
  return { s, device, send, add, item };
}

describe('the picture that came with a text', () => {
  it('goes on the words that were just kept, encrypted, and is taken away with them', async () => {
    const w = await setup();
    const { id } = await w.send('I am so proud of you. You worked so hard for this.');
    expect((await w.add(id!)).status).toBe(200);
    expect(await w.item(id!)).toMatchObject({ mediaType: 'image/png', kind: 'mixed', quote: expect.stringContaining('proud') });
    const media = await call(`/api/v1/items/${id}/media`, asUser(w.s));
    expect(new Uint8Array(await media.arrayBuffer())).toEqual(PNG_1X1);
    const stored = await env.MEDIA.get(`u/${w.s.userId}/${id}`);
    expect(new Uint8Array(await stored!.arrayBuffer())).not.toEqual(PNG_1X1);
    await call(`/api/v1/items/${id}`, asUser(w.s, { method: 'DELETE' }));
    expect(await env.MEDIA.head(`u/${w.s.userId}/${id}`)).toBeNull();
  });

  it('never replaces one, and never goes on anything else', async () => {
    const w = await setup();
    const { id } = await w.send('I am so proud of you. You worked so hard for this.');
    expect((await w.add(id!)).status).toBe(200);
    expect((await w.add(id!)).status).toBe(404);
    // Someone else's key, an item that is not there, words added by hand, and words kept a while ago.
    const other = await setup();
    const { id: mine } = await w.send('Thank you so much for everything you did for me this year.');
    expect((await other.add(mine!)).status).toBe(404);
    expect((await w.add('itm_none')).status).toBe(404);
    const byHand = (await (await call('/api/v1/items', asUser(w.s, { method: 'POST', body: { quote: 'You matter to me.' } }))).json()) as { id: string };
    expect((await w.add(byHand.id)).status).toBe(404);
    await env.DB.prepare('UPDATE items SET created_at = created_at - 7200000 WHERE id = ?1').bind(mine).run();
    expect((await w.add(mine!)).status).toBe(404);
    expect((await w.item(mine!))!.mediaType).toBeNull();
    expect(await env.MEDIA.head(`u/${w.s.userId}/${mine}`)).toBeNull();
  });

  it('is only for a device that may send, and only for a real picture', async () => {
    const w = await setup();
    const { id } = await w.send('I am so proud of you. You worked so hard for this.');
    const agent = await createToken(w.s, 'agent', ['add']);
    expect((await w.add(id!, agent)).status).toBe(403);
    expect((await call(`/api/v1/capture/${id}/picture`, { method: 'PUT', body: '{}' })).status).toBe(401);
    expect((await w.add(id!, w.device, { base64: base64(new TextEncoder().encode('not a picture')), mediaType: 'image/png' })).status).toBe(400);
    expect((await w.item(id!))!.mediaType).toBeNull();
  });
});
