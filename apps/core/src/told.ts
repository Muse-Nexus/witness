/**
 * Good things the person told an assistant (SPEC §9, `witness_told`). One door for both ways
 * in, the MCP tool and `POST /api/v1/told`, so the day's limit, the label and the date are the
 * same for each. capture() and own-words.ts decide what is kept.
 */
import { capture, createJudge } from './capture.js';
import type { Keyring } from './crypto.js';
import type { AppEnv, Config } from './env.js';
import { hitRateLimit } from './store/ratelimit.js';

export const MAX_TOLD_CHARS = 1000;
/** Things a day one key may send that the person told it, by either way in. */
export const TOLD_PER_DAY = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ToldDeps {
  env: AppEnv;
  cfg: Config;
  keyring: Keyring;
  now: number;
  userId: string;
  tokenId: string;
  tokenLabel: string;
}

export interface Told {
  words: string;
  /** 'mine': the person's own sentence. 'theirs': another person's words that they quoted. */
  whose: 'mine' | 'theirs';
  fromName?: string | null;
  occurredAt: number | null;
  /** The sender's own id for this, so sending it again adds nothing. */
  sourceRef?: string | null;
}

/** Hands it to capture. Never says what was kept; only whether the day's limit was reached. */
export async function keepTold(deps: ToldDeps, told: Told): Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }> {
  const limit = await hitRateLimit(deps.env.DB, {
    key: await deps.keyring.rateLimitKeyFor(`told:${deps.tokenId}`),
    limit: TOLD_PER_DAY,
    windowMs: DAY_MS,
    now: deps.now,
  });
  if (!limit.allowed) return { allowed: false, retryAfterSeconds: limit.retryAfterMs / 1000 };
  await capture(
    { env: deps.env, cfg: deps.cfg, keyring: deps.keyring, now: deps.now, judge: createJudge(deps.env, deps.cfg) },
    deps.userId,
    {
      sourceType: 'agent',
      text: told.words,
      fromName: told.fromName ?? null,
      // Told today: their own news is dated the day they told it, unless they said when.
      // When someone else said something is not known unless the person says.
      occurredAt: told.occurredAt ?? (told.whose === 'mine' ? deps.now : null),
      sourceLabel: `Told to ${deps.tokenLabel}`,
      sourceRef: told.sourceRef ?? null,
      neutralDuplicates: true,
      // The person said it to keep it (the switch): the same rules as an add they asked for.
      ...(told.whose === 'mine' ? { own: true } : { personChosen: true }),
    },
  );
  return { allowed: true };
}
