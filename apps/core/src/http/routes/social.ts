/** Social Fanout: connecting, disconnecting, and the signed deliveries it sends (SPEC §8, "Social media"). */
import { Hono } from 'hono';
import { z } from 'zod';
import { connectSocialFanout, receiveSocialEvent, SIGNATURE_HEADER } from '../../social-fanout.js';
import { hitRateLimit } from '../../store/ratelimit.js';
import { deleteSocialLink, findSocialLink, getSocialLink } from '../../store/social.js';
import { requireSession } from '../auth.js';
import { requireUser, type AppContext, type HonoEnv } from '../context.js';
import { notFound, rateLimited, unauthorized } from '../errors.js';
import { jsonBody } from '../middleware.js';

const Connect = z
  .object({
    /** Used once, in this request, and never stored. */
    apiKey: z.string().trim().min(8).max(400).regex(/^[\x21-\x7e]+$/, 'That does not look like a Social Fanout key.'),
    lookBack: z.boolean().optional(),
  })
  .strict();

const deps = (c: AppContext) => ({ env: c.env, cfg: c.get('cfg'), keyring: c.get('keyring'), now: c.get('now') });

export const socialApi = new Hono<HonoEnv>();

async function current(c: AppContext, userId: string) {
  const link = await getSocialLink(c.env.DB, userId);
  return { connection: link ? { connectedAt: link.created_at, lastEventAt: link.last_event_at } : null };
}

socialApi.get('/', requireSession, async (c) => c.json(await current(c, requireUser(c).userId)));

socialApi.post('/', requireSession, async (c) => {
  const { userId } = requireUser(c);
  const body = await jsonBody(c, Connect);
  // A signed-in session cannot be used to try keys at Social Fanout by the hundred.
  const limit = await hitRateLimit(c.env.DB, { key: await c.get('keyring').rateLimitKeyFor(`social:${userId}`), limit: 10, windowMs: 60 * 60 * 1000, now: c.get('now') });
  if (!limit.allowed) throw rateLimited(Math.ceil(limit.retryAfterMs / 1000));
  await connectSocialFanout(deps(c), userId, { apiKey: body.apiKey, lookBack: body.lookBack ?? false });
  return c.json(await current(c, userId), 201);
});

socialApi.delete('/', requireSession, async (c) => {
  await deleteSocialLink(c.env.DB, requireUser(c).userId);
  return c.json({ connection: null });
});

/** Deliveries carry a signature, not a sign-in. The answer never says what was kept. */
export const hooksApi = new Hono<HonoEnv>();

hooksApi.post('/social-fanout/:id', async (c) => {
  const id = c.req.param('id');
  const link = /^[0-9a-f-]{36}$/.test(id) ? await findSocialLink(c.env.DB, id) : null;
  if (!link) throw notFound('Nothing is connected here.');
  if (!(await receiveSocialEvent(deps(c), link, c.req.header(SIGNATURE_HEADER), await c.req.text()))) throw unauthorized('That signature is not valid.');
  return c.json({ ok: true });
});
