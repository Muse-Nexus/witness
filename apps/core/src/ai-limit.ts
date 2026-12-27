/**
 * The most AI checks a day, for one person and for everyone together. Each is a paid model call,
 * and sign-ups are open: without this a busy day, or a flood of new accounts, is an open bill.
 * Past the limit nothing is lost that the rules would keep: they decide alone until tomorrow (UTC).
 */
import type { ModelJudge } from '@witness/detector';
import type { Keyring } from './crypto.js';
import type { Config } from './env.js';
import type { Mailer } from './mail/index.js';
import { first } from './store/db.js';
import { hitRateLimit } from './store/ratelimit.js';

const DAY_MS = 24 * 60 * 60 * 1000;

interface LimitDeps {
  db: D1Database;
  cfg: Pick<Config, 'aiChecksPerDay'>;
  keyring: Keyring;
  now: number;
}

const keyFor = (keyring: Keyring, scope: string) => keyring.rateLimitKeyFor(`ai-check:${scope}`);

/** The same judge, answering nothing once today's checks are used up. Counts only real questions. */
export function withinDailyLimit(judge: ModelJudge, userId: string, { db, cfg, keyring, now }: LimitDeps): ModelJudge {
  const allowed = async (scope: string, limit: number) =>
    (await hitRateLimit(db, { key: await keyFor(keyring, scope), limit, windowMs: DAY_MS, now })).allowed;
  return {
    async judge(input, closer) {
      // The person first: someone past their own limit never uses up everyone's.
      if (!(await allowed(userId, cfg.aiChecksPerDay.person)) || !(await allowed('all', cfg.aiChecksPerDay.all))) return null;
      return judge.judge(input, closer);
    },
  };
}

/** From the cron: one email a day at most to whoever runs this Witness, when the shared limit turned a check away. */
export async function tellLimitReached({ db, cfg, keyring, mailer, now }: LimitDeps & { cfg: Pick<Config, 'aiChecksPerDay' | 'operatorEmail'>; mailer: Mailer }): Promise<boolean> {
  const limit = cfg.aiChecksPerDay.all;
  // Zero is a choice (no AI checks), not news.
  if (!cfg.operatorEmail || limit === 0) return false;
  const row = await first<{ count: number; window_start: number }>(
    db.prepare('SELECT count, window_start FROM rate_limits WHERE key = ?1').bind(await keyFor(keyring, 'all')),
  );
  if (!row || row.window_start !== Math.floor(now / DAY_MS) * DAY_MS || row.count <= limit) return false;
  const told = await hitRateLimit(db, { key: await keyFor(keyring, 'told'), limit: 1, windowMs: DAY_MS, now });
  if (!told.allowed) return false;
  const lines = [
    `This Witness used all ${limit} of today’s AI checks. Until midnight UTC the rules decide alone, which costs nothing. Everything they would keep is still kept.`,
    'If this is ordinary use and you want more, raise WITNESS_AI_CHECKS_PER_DAY. If it is a surprise, look at who signed up today.',
  ];
  await mailer.send({
    kind: 'operator',
    to: cfg.operatorEmail,
    subject: 'Witness: today’s AI checks are used up',
    text: lines.join('\n\n'),
    html: lines.map((l) => `<p>${l}</p>`).join(''),
  });
  return true;
}
