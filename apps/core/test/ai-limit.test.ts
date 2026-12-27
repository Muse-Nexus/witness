/** The most AI checks a day, for one person and for everyone (SPEC §6, "Daily limit"). Fictional people only. */
import { beforeEach, describe, expect, it } from 'vitest';
import { tellLimitReached } from '../src/ai-limit.js';
import { capture } from '../src/capture.js';
import { config, type AppEnv } from '../src/env.js';
import type { OutgoingMail } from '../src/mail/index.js';
import { updateUser } from '../src/store/users.js';
import { keyring, signIn, testEnv, type Session } from './helpers.js';

const NOON = Date.UTC(2026, 11, 27, 12);
const DAY = 24 * 3_600_000;
/** Borderline: the rules alone leave these in Maybe, and a yes from the model saves them. */
const warm = (n: number) => `Thank you for volunteering every Friday. The kids light up when you walk in. Week ${n}.`;

function witness(over: Record<string, string>) {
  const env = { ...testEnv, OPERATOR_EMAIL: 'operator@example.com', ...over } as unknown as AppEnv;
  const cfg = config(env);
  const read: string[] = [];
  const sent: OutgoingMail[] = [];
  const judge = {
    judge: async (c: { text: string }) => {
      read.push(c.text);
      return { isEvidence: true, directedAtRecipient: true, category: 'gratitude' as const, quote: c.text, confidence: 1 };
    },
  };
  const keep = async (s: Session, words: string, now = NOON) =>
    (await capture({ env, cfg, keyring: keyring(), now, judge }, s.userId, { sourceType: 'text', text: words, fromName: 'Robin', fromHandle: '+15555550120', threadKind: 'direct' })).status;
  const tell = (now = NOON) => tellLimitReached({ db: env.DB, cfg, keyring: keyring(), now, mailer: { send: async (m) => (sent.push(m), {}) } });
  return { read, sent, keep, tell };
}

beforeEach(async () => {
  await testEnv.DB.prepare('DELETE FROM rate_limits').run();
});

describe('AI checks a day', () => {
  it('counts both kinds of check for a person, then the rules decide alone until tomorrow', async () => {
    const s = await signIn();
    await updateUser(testEnv.DB, s.userId, { closerLookSince: NOON });
    const w = witness({ WITNESS_AI_CHECKS_PER_PERSON: '2' });
    expect(await w.keep(s, warm(1))).toBe('saved');
    expect(await w.keep(s, 'Saved you a plate, it is in the oven.')).toBe('maybe');
    // Nothing the rules keep is lost: it waits in Maybe instead of being saved.
    expect(await w.keep(s, warm(2))).toBe('maybe');
    expect(w.read).toHaveLength(2);
    expect(await w.keep(s, warm(3), NOON + DAY)).toBe('saved');
  });

  it('never counts a message the rules settle by themselves', async () => {
    const s = await signIn();
    const w = witness({ WITNESS_AI_CHECKS_PER_PERSON: '1' });
    for (const words of ['See you at six.', 'Your code is 123456.', 'I am so proud of you. You worked so hard for this.']) await w.keep(s, words);
    expect(w.read).toEqual([]);
    expect(await w.keep(s, warm(1))).toBe('saved');
  });

  it('holds everyone together to one limit, and one person cannot use it up alone', async () => {
    const [a, b, c] = [await signIn(), await signIn(), await signIn()];
    const w = witness({ WITNESS_AI_CHECKS_PER_PERSON: '2', WITNESS_AI_CHECKS_PER_DAY: '3' });
    for (let n = 0; n < 6; n += 1) await w.keep(a, warm(n));
    expect(w.read).toHaveLength(2);
    expect(await w.keep(b, warm(1))).toBe('saved');
    expect(await w.tell()).toBe(false);
    expect(await w.keep(c, warm(1))).toBe('maybe');
    expect(w.read).toHaveLength(3);
    // Whoever runs this Witness hears once a day, with no word of anyone's.
    expect(await w.tell()).toBe(true);
    expect(await w.tell(NOON + 900_000)).toBe(false);
    expect(await w.tell(NOON + DAY)).toBe(false);
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0]).toMatchObject({ kind: 'operator', to: 'operator@example.com' });
    expect(w.sent[0]!.text).not.toContain('Friday');
  });

  it('has a limit unless the operator says otherwise, and refuses a value it cannot read', () => {
    expect(config(testEnv).aiChecksPerDay).toEqual({ person: 50, all: 500 });
    expect(() => config({ ...testEnv, WITNESS_AI_CHECKS_PER_DAY: 'lots' } as unknown as AppEnv)).toThrow('WITNESS_AI_CHECKS_PER_DAY');
  });
});
