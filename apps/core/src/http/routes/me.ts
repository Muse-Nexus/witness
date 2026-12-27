import { Hono } from 'hono';
import { z } from 'zod';
import { isValidTimeZone } from '../../rhythm.js';
import { countUse } from '../../store/usage.js';
import { statusSummary } from '../../status.js';
import { getUserById, rotateInboundSlug, updateUser, type UserRow } from '../../store/users.js';
import { inboundAddressFor, type Config } from '../../env.js';
import { requireAuth, requireSession } from '../auth.js';
import { requireUser, type HonoEnv } from '../context.js';
import { badRequest, notFound } from '../errors.js';
import { jsonBody } from '../middleware.js';

export const meApi = new Hono<HonoEnv>();

export function inboundAddress(user: UserRow, cfg: Config): string {
  return inboundAddressFor(cfg, user.inbound_slug);
}

function meJson(user: UserRow, cfg: Config) {
  return {
    email: user.email,
    displayName: user.display_name,
    timezone: user.timezone,
    inboundAddress: inboundAddress(user, cfg),
    createdAt: user.created_at,
    closerLook: user.closer_look_since !== null,
  };
}

const PatchMe = z
  .object({
    displayName: z.string().trim().max(80).nullable().optional(),
    timezone: z.string().refine(isValidTimeZone, 'Unknown time zone.').optional(),
    /** Lets the AI check read personal messages the rules have no phrase for (SPEC §6). */
    closerLook: z.boolean().optional(),
  })
  .strict();

meApi.get('/me', requireSession, async (c) => {
  const user = await getUserById(c.env.DB, requireUser(c).userId);
  if (!user) throw notFound();
  // The web app asks this once each time it is opened.
  c.executionCtx.waitUntil(countUse(c.env.DB, user.id, 'opened', c.get('now')));
  return c.json(meJson(user, c.get('cfg')));
});

meApi.patch('/me', requireSession, async (c) => {
  const { userId } = requireUser(c);
  const body = await jsonBody(c, PatchMe);
  if (body.closerLook && c.get('cfg').judge === 'none') throw badRequest('This Witness has no AI check, so there is nothing to look closer with.');
  await updateUser(c.env.DB, userId, {
    ...(body.displayName !== undefined ? { displayName: body.displayName === '' ? null : body.displayName } : {}),
    ...(body.timezone !== undefined ? { timezone: body.timezone } : {}),
    ...(body.closerLook !== undefined ? { closerLookSince: body.closerLook ? c.get('now') : null } : {}),
  });
  const user = await getUserById(c.env.DB, userId);
  if (!user) throw notFound();
  return c.json(meJson(user, c.get('cfg')));
});

/**
 * A new Witness address, for when the old one was shared or seen by someone it should not
 * have been. Mail to the old address is turned away from then on.
 */
meApi.post('/me/inbound-address', requireSession, async (c) => {
  const { userId } = requireUser(c);
  await rotateInboundSlug(c.env.DB, userId);
  const user = await getUserById(c.env.DB, userId);
  if (!user) throw notFound();
  return c.json(meJson(user, c.get('cfg')));
});

meApi.get('/status', requireAuth({ session: true, agent: 'status', device: 'status' }), async (c) => {
  const { userId } = requireUser(c);
  const [summary, user] = await Promise.all([statusSummary(c.env.DB, userId, c.get('now')), getUserById(c.env.DB, userId)]);
  // A collector (Witness for Mac) sends messages with no known phrase only from this time on, and
  // only while there is an AI check here to read them.
  const closerLookSince = c.get('cfg').judge === 'none' ? null : (user?.closer_look_since ?? null);
  return c.json({ ...summary, closerLookSince });
});
