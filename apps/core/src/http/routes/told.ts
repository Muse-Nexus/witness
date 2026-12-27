/**
 * POST /api/v1/told: the person's own words about something good, from an assistant that does
 * not speak MCP (SPEC §9, "Keeping what it is told"). The same switch, rules and answer as
 * `witness_told` with `whose: "mine"`. Someone else's words go to `/api/v1/capture`.
 *
 * It is its own route, not a field on capture, so a Witness that does not have it answers 404
 * instead of keeping the person's words as something someone said to them.
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { ASSISTANT_ADD_ANSWER } from '../../capture.js';
import { OccurredAtMs } from '../../dates.js';
import { MAX_TOLD_CHARS, keepTold } from '../../told.js';
import { requireAuth } from '../auth.js';
import { requireUser, type HonoEnv } from '../context.js';
import { badRequest, forbidden, rateLimited } from '../errors.js';
import { jsonBody } from '../middleware.js';

/** Strict: a name or an image sent here would be dropped without a word, so it is refused. */
const ToldBody = z
  .object({
    words: z.string().min(1).max(MAX_TOLD_CHARS, `words can be up to ${MAX_TOLD_CHARS} characters.`),
    occurredAt: OccurredAtMs.optional(),
    sourceRef: z.string().min(1).max(500).optional(),
  })
  .strict();

export const toldApi = new Hono<HonoEnv>();

toldApi.post('/', requireAuth({ agent: 'told' }), async (c) => {
  const auth = requireUser(c);
  if (auth.kind !== 'token') throw forbidden();
  const body = await jsonBody(c, ToldBody, { example: '{"words": "…"}' });
  if (body.words.trim() === '') throw badRequest('words is empty.');
  const kept = await keepTold(
    {
      env: c.env,
      cfg: c.get('cfg'),
      keyring: c.get('keyring'),
      now: c.get('now'),
      userId: auth.userId,
      tokenId: auth.tokenId,
      tokenLabel: auth.label,
    },
    { words: body.words, whose: 'mine', occurredAt: body.occurredAt ?? null, sourceRef: body.sourceRef ?? null },
  );
  if (!kept.allowed) throw rateLimited(kept.retryAfterSeconds);
  return c.json(ASSISTANT_ADD_ANSWER, 202);
});
