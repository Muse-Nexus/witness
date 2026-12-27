/** The 15-minute cron: rhythm delivery, then housekeeping. */
import { sweepDeletedAccounts } from './account.js';
import { tellLimitReached } from './ai-limit.js';
import { Keyring } from './crypto.js';
import { runDueRhythms, type CronReport } from './delivery.js';
import { config, type AppEnv } from './env.js';
import { createMailer } from './mail/index.js';
import { sweepMediaKeys } from './media.js';
import { stepModelUpdates } from './model-updates.js';
import { run } from './store/db.js';
import { pruneConfirmations } from './store/confirmations.js';
import { pruneRateLimits } from './store/ratelimit.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Expired sign-in links, sessions, offers and confirmations are useless; old counters too. */
export async function housekeeping(db: D1Database, now: number): Promise<void> {
  await Promise.all([
    run(db.prepare('DELETE FROM magic_links WHERE expires_at < ?1').bind(now - DAY_MS)),
    run(db.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(now)),
    run(db.prepare('DELETE FROM oauth_codes WHERE expires_at < ?1').bind(now - DAY_MS)),
    // Kept past the offer cooldown (a week's quiet after an unanswered one), then dropped.
    run(db.prepare('DELETE FROM offers WHERE expires_at < ?1').bind(now - 8 * DAY_MS)),
    pruneRateLimits(db, now - DAY_MS),
    pruneConfirmations(db, now),
  ]);
}

export async function runScheduled(env: AppEnv, now: number): Promise<CronReport> {
  const cfg = config(env);
  const mailer = createMailer(env, cfg);
  const keyring = Keyring.fromSecret(env.WITNESS_MASTER_KEY);
  const report = await runDueRhythms({ env, cfg, keyring, mailer, now });
  await housekeeping(env.DB, now);
  // What deleting an account or removing an item could not finish by itself.
  const deletedAccounts = await sweepDeletedAccounts(env, now);
  const removedImages = await sweepMediaKeys(env);
  await tellLimitReached({ db: env.DB, cfg, keyring, mailer, now }).catch(() => console.error(JSON.stringify({ event: 'ai_limit.tell_failed' })));
  // Last, and never in the way of the rest: a model test that fails is tried again.
  const modelUpdates = await stepModelUpdates({ env, cfg, mailer, now }).catch((error: unknown) => {
    console.error(JSON.stringify({ event: 'model_updates.error', error: error instanceof Error ? error.message.slice(0, 80) : 'unknown' }));
    return 'error';
  });
  console.log(JSON.stringify({ event: 'cron', ...report, deletedAccounts, removedImages, modelUpdates }));
  return report;
}
