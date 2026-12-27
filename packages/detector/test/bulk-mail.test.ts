/** Newsletters and shop mail are never worth a model call, with or without an unsubscribe header. Made-up senders. */
import { describe, expect, it } from 'vitest';
import { extractEmailEvidence } from '../src/email.js';
import { detectWithModel, lookCloser } from '../src/model.js';
import { detect } from '../src/rules.js';
import type { Candidate, ModelJudge } from '../src/types.js';

interface Mail {
  what: string;
  from?: [name: string, address: string];
  subject?: string;
  text: string;
  headers?: Record<string, string>;
}

const SHOP: [string, string] = ['Fern & Fold', 'hello@fernfold.example'];
const LENA: [string, string] = ['Lena at Fern & Fold', 'lena@fernfold.example'];
const YOGA: [string, string] = ['Tidal Yoga', 'hello@tidalyoga.example'];
const POSES = 'This week we put together five gentle poses that help you wind down before bed. Read the whole thing on our blog.';
/** Borderline for the rules, so without a sign of bulk it would go to the model. */
const WARM = 'Thank you for volunteering every Friday. The kids light up when you walk in.';

const BULK: Mail[] = [
  { what: 'an unsubscribe header', text: 'We love you! Thank you for being part of our family this year.', headers: { 'List-Unsubscribe': '<x>' } },
  { what: 'an unsubscribe footer', text: 'We appreciate you so much. It means the world to our little team.\n\nUnsubscribe | View in browser' },
  { what: 'a preferences footer', from: LENA, text: 'I am so grateful for you. You helped us get through a hard year.\n\nManage your preferences or opt out of these emails.' },
  { what: 'a shop subject', from: LENA, subject: 'New arrivals', text: 'The spring boxes are here and we packed them with things we think you will like.' },
  { what: 'a feedback id', from: YOGA, text: 'You showed up for yourself this week and we are so proud of you.', headers: { 'Feedback-ID': '1:2:3:mailer' } },
  { what: 'a campaign header', from: YOGA, text: POSES, headers: { 'X-Campaign': 'abc' } },
  { what: 'an automatic mark', text: 'You had a great week and your friends cheered for you eleven times.', headers: { 'Auto-Submitted': 'auto-generated' } },
  { what: 'a view in browser line', text: 'View this email in your browser\n\nThis month we read three books that made us laugh out loud.' },
  { what: 'only a mailing service header', from: YOGA, text: POSES, headers: { 'X-SG-EID': 'abc' } },
  { what: 'only another service header', from: YOGA, text: WARM, headers: { 'X-Mailgun-Sid': 'abc' } },
  { what: 'only a bounce address', from: YOGA, text: POSES, headers: { 'Return-Path': '<bounces+123-ab=c@mail.tidalyoga.example>' } },
  { what: 'only a counted link', from: LENA, text: `${WARM} https://click.fernfold.example/x?utm_source=list&utm_medium=email` },
];

async function asked(mail: Mail): Promise<{ calls: number; decision: string }> {
  const [name, address] = mail.from ?? SHOP;
  const found = extractEmailEvidence({ text: mail.text, subject: mail.subject ?? 'A note', from: { name, address }, headers: mail.headers ?? {} });
  const candidate: Candidate = { text: found.text, channel: 'email', headers: found.headers, ...(found.subject ? { subject: found.subject } : {}), ...(found.from ? { from: found.from } : {}) };
  let calls = 0;
  const judge: ModelJudge = { judge: async () => ((calls += 1), null) };
  const { decision } = await detectWithModel(candidate, judge);
  await lookCloser(candidate, detect(candidate), judge);
  return { calls, decision };
}

describe('mail sent to many', () => {
  it.each(BULK)('never reaches the model: $what', async (mail) => {
    expect((await asked(mail)).calls).toBe(0);
  });

  it('still reaches the model when a person wrote it', async () => {
    const mei: [string, string] = ['Mei Tanaka', 'mei@example.com'];
    expect((await asked({ what: 'warm', from: mei, text: WARM, headers: { 'Return-Path': '<mei@example.com>' } })).calls).toBe(1);
    expect((await asked({ what: 'everyday', from: mei, text: 'I moved my shift so I can be at your thing Saturday.' })).calls).toBe(1);
    // A link someone shares is not a newsletter.
    expect((await asked({ what: 'link', from: mei, text: `${WARM} https://news.example/a?utm_source=share&utm_medium=social` })).calls).toBe(1);
  });

  it('only skips the model: what the rules found is kept', async () => {
    expect((await asked({ what: 'warm', from: YOGA, text: WARM, headers: { 'X-SG-EID': 'abc' } })).decision).toBe('maybe');
  });
});
