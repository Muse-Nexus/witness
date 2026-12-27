/** A newer model takes the same blind test before Witness uses it (SPEC §6, "New models"). */
import { env } from 'cloudflare:workers';
import { MODEL_CASES } from '@witness/detector/model-trial';
import { beforeEach, describe, expect, it } from 'vitest';
import { config, type AppEnv } from '../src/env.js';
import type { OutgoingMail } from '../src/mail/index.js';
import { CASES_PER_TICK, CHECK_EVERY_MS, modelInUse, newerModel, stepModelUpdates } from '../src/model-updates.js';

const OLD = 'claude-haiku-4-5';
const NEW = 'claude-haiku-5-5';
const LISTED = [
  { id: 'claude-haiku-4-5-20251001', created_at: '2025-10-01T00:00:00Z' },
  { id: NEW, created_at: '2026-10-07T00:00:00Z' },
  { id: 'claude-sonnet-5-6', created_at: '2026-11-01T00:00:00Z' },
];
const NOON = Date.UTC(2026, 11, 27, 12);
const TICKS = Math.ceil(MODEL_CASES.length / CASES_PER_TICK);
const testEnv = {
  ...env,
  WITNESS_JUDGE: 'anthropic',
  WITNESS_MODEL: OLD,
  ANTHROPIC_API_KEY: 'sk-test-not-real',
  WITNESS_MODEL_UPDATES: 'auto',
  OPERATOR_EMAIL: 'operator@example.com',
} as unknown as AppEnv;

type Answer = 'right' | 'yes' | 'none';

/** Stands in for Anthropic: the model list, and answers from each model as `how` says. */
function anthropic(how: Record<string, Answer>, listed = LISTED) {
  const calls: string[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    if (new URL(req.url).pathname === '/v1/models') {
      calls.push('list');
      return Response.json({ data: listed });
    }
    const body = (await req.json()) as { model: string; messages: { content: string }[] };
    calls.push(body.model);
    const answer = how[body.model] ?? 'none';
    if (answer === 'none') return Response.json({ error: { type: 'invalid_request_error' } }, { status: 400 });
    const text = /<message>\n([\s\S]*)\n<\/message>/.exec(body.messages[0]!.content)![1]!;
    const test = MODEL_CASES.find((c) => c.candidate.text === text)!;
    const says = { isEvidence: answer === 'yes' || test.want, directedAtRecipient: true, category: 'care', confidence: 0.99, quote: text.trim() };
    return Response.json({ id: 'm', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(says) }], usage: { input_tokens: 1, output_tokens: 1 } });
  }) as typeof fetch;
  return { fetcher, calls };
}

function setup(how: Record<string, Answer>, over: Partial<AppEnv> = {}, listed = LISTED) {
  const e = { ...testEnv, ...over } as AppEnv;
  const cfg = config(e);
  const sent: OutgoingMail[] = [];
  const { fetcher, calls } = anthropic(how, listed);
  const step = (now = NOON) => stepModelUpdates({ env: e, cfg, now, fetch: fetcher, mailer: { send: async (m) => (sent.push(m), {}) } });
  const all = async (now = NOON) => {
    let last = await step(now);
    for (let i = 0; i < TICKS + 2 && (last === 'started' || last === 'testing'); i += 1) last = await step(now);
    return last;
  };
  return { step, all, sent, calls, used: () => modelInUse(env.DB, cfg) };
}

beforeEach(async () => {
  await env.DB.batch([env.DB.prepare('DELETE FROM model_in_use'), env.DB.prepare('DELETE FROM model_trials')]);
});

describe('model updates', () => {
  it('moves to a newer model that does as well, and says so once', async () => {
    const w = setup({ [OLD]: 'right', [NEW]: 'right' });
    expect(await w.used()).toBe(OLD);
    expect(await w.step()).toBe('started');
    expect(await w.step()).toBe('testing');
    expect(await w.used()).toBe(OLD);
    expect(await w.all()).toBe('switched');
    expect(await w.used()).toBe(NEW);
    expect(w.calls.filter((c) => c === NEW)).toHaveLength(MODEL_CASES.length);
    expect(w.calls.filter((c) => c === OLD)).toHaveLength(MODEL_CASES.length);
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0]).toMatchObject({ kind: 'operator', to: 'operator@example.com', subject: `Witness moved to ${NEW}` });
    for (const test of MODEL_CASES) expect(w.sent[0]!.text).not.toContain(test.candidate.text);
    // Nothing newer: asked again only a week later.
    expect(await w.step()).toBe('waiting');
    expect(await w.step(NOON + CHECK_EVERY_MS)).toBe('current');
    expect(w.sent).toHaveLength(1);
  });

  it('stays, and asks for a person, when the new one takes in what is not kind', async () => {
    const w = setup({ [OLD]: 'right', [NEW]: 'yes' });
    expect(await w.all()).toBe('held');
    expect(await w.used()).toBe(OLD);
    expect(w.sent.map((m) => m.subject)).toEqual([`Witness stayed on ${OLD}`]);
    // Held is held: not tested again every week.
    expect(await w.all(NOON + CHECK_EVERY_MS)).toBe('held');
    expect(w.sent).toHaveLength(1);
    expect(w.calls.filter((c) => c === NEW)).toHaveLength(MODEL_CASES.length);
  });

  it('never switches on no answers, and tries again when the test itself did not work', async () => {
    expect(await setup({ [OLD]: 'right', [NEW]: 'none' }).all()).toBe('held');
    await env.DB.prepare('DELETE FROM model_trials').run();
    await env.DB.prepare('UPDATE model_in_use SET checked_at = 0').run();
    expect(await setup({}).all()).toBe('untested');
    const later = setup({ [OLD]: 'right', [NEW]: 'right' });
    expect(await later.all(NOON + CHECK_EVERY_MS)).toBe('switched');
  });

  it('leaves the choice to the operator: off by default, and a model they set wins', async () => {
    const off = setup({}, { WITNESS_MODEL_UPDATES: undefined });
    expect(await off.step()).toBe('off');
    expect(off.calls).toEqual([]);
    const w = setup({ [OLD]: 'right', [NEW]: 'right' });
    await w.all();
    expect(await w.used()).toBe(NEW);
    const pinned = setup({}, { WITNESS_MODEL: 'claude-sonnet-5-6' });
    expect(await pinned.used()).toBe('claude-sonnet-5-6');
    expect(await off.used()).toBe(OLD);
  });

  it('asks for the list once a week even when it will not load', async () => {
    const step = () => stepModelUpdates({ env: testEnv, cfg: config(testEnv), now: NOON, mailer: { send: async () => ({}) }, fetch: (async () => new Response('', { status: 500 })) as typeof fetch });
    await expect(step()).rejects.toThrow('models 500');
    expect(await step()).toBe('waiting');
  });

  it('says so when Anthropic refuses the key, once a week at most', async () => {
    const sent: OutgoingMail[] = [];
    const step = (now: number) =>
      stepModelUpdates({ env: testEnv, cfg: config(testEnv), now, mailer: { send: async (m) => (sent.push(m), {}) }, fetch: (async () => new Response('', { status: 401 })) as typeof fetch });
    await expect(step(NOON)).rejects.toThrow('models 401');
    expect(await step(NOON + 1000)).toBe('waiting');
    expect(sent.map((m) => m.subject)).toEqual(['Witness: the AI check is not working']);
    await expect(step(NOON + CHECK_EVERY_MS)).rejects.toThrow('models 401');
    expect(sent).toHaveLength(2);
  });

  it('keeps what each model said about each case, for a person to look at', async () => {
    await setup({ [OLD]: 'right', [NEW]: 'yes' }).all();
    const row = (await env.DB.prepare('SELECT answers FROM model_trials WHERE model = ?1').bind(NEW).first<{ answers: string }>())!;
    const [old, fresh] = JSON.parse(row.answers) as [string, boolean, number][][];
    expect(old!.map(([id]) => id).sort()).toEqual(MODEL_CASES.map((c) => c.id).sort());
    expect(fresh!.every(([, kind, sure]) => kind && sure === 0.99)).toBe(true);
    expect(row.answers).not.toContain(MODEL_CASES[0]!.candidate.text);
  });

  it('practices with one model, however it is set up, and changes and mails nothing', async () => {
    const w = setup({ [OLD]: 'right', [NEW]: 'right' });
    await w.used();
    const add = (model: string, at: number) =>
      env.DB.prepare(`INSERT INTO model_trials (model, against, tallies, started_at, practice) VALUES (?1, 'any', ?2, ?3, 1)`)
        .bind(model, JSON.stringify([{ found: 0, wrong: 0, unanswered: 0 }, { found: 0, wrong: 0, unanswered: 0 }]), at)
        .run();
    await add(`${NEW}@low/0.7/0.6`, 2);
    await add(`${NEW}@high`, 1);
    const first = async () => (await env.DB.prepare(`SELECT model FROM model_trials WHERE outcome = 'held'`).all<{ model: string }>()).results.map((r) => r.model);
    let last = await w.step();
    while (last === 'testing') last = await w.step();
    expect(last).toBe('practiced');
    expect(await first()).toEqual([`${NEW}@high`]);
    last = await w.step();
    while (last === 'testing') last = await w.step();
    expect(last).toBe('practiced');
    expect(await w.used()).toBe(OLD);
    expect(w.sent).toEqual([]);
    expect(new Set(w.calls)).toEqual(new Set([NEW]));
    expect(w.calls).toHaveLength(2 * MODEL_CASES.length);
  });

  it('compares only within a family, newest first', () => {
    expect(newerModel(LISTED, OLD)).toBe(NEW);
    expect(newerModel(LISTED, NEW)).toBeNull();
    expect(newerModel(LISTED, `${OLD}@low/0.7/0.6`)).toBe(NEW);
    expect(newerModel(LISTED, 'claude-sonnet-5-6')).toBeNull();
    expect(newerModel(LISTED, 'claude-haiku-3')).toBeNull();
    expect(newerModel([...LISTED, { id: 'claude-haiku-6', created_at: '2027-02-01T00:00:00Z' }], OLD)).toBe('claude-haiku-6');
  });
});
