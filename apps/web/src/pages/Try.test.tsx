import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test/render';
import { SAMPLES, check } from './Try';

describe('Try it, no account', () => {
  it('opens without signing in and keeps the crisis line in view', async () => {
    renderApp('/try');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('See what Witness would keep.');
    expect(screen.getAllByRole('link', { name: '988' }).length).toBeGreaterThan(0);
  });

  it('keeps a kind sample word for word', async () => {
    renderApp('/try');
    fireEvent.click(await screen.findByRole('button', { name: 'A thank-you text' }));
    expect(screen.getByRole('heading', { name: 'Witness would keep this.' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: /example/i })).toHaveTextContent(SAMPLES[0]!.text);
  });

  it('puts an unsure one in Maybe and skips a newsletter and plans', () => {
    expect(check(SAMPLES[2]!.text).kind).toBe('maybe');
    expect(check(SAMPLES[3]!.text)).toEqual({
      kind: 'skip',
      why: 'This reads like a newsletter or an automated message, so Witness would leave it alone.',
    });
    expect(check(SAMPLES[4]!.text).kind).toBe('skip');
  });

  it('checks what the visitor pastes, and only shows exact words', async () => {
    renderApp('/try');
    const text = 'I am so proud of you for finishing that course. You worked so hard for it.';
    fireEvent.change(await screen.findByLabelText('The message, as it was sent'), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Check it' }));
    const card = screen.getByRole('article', { name: /example/i });
    expect(text).toContain(card.querySelector('blockquote')?.textContent?.replace(/^“|”$/g, '').trim() ?? '');
  });

  it('never keeps a message about harm', () => {
    const r = check('I want to hurt myself tonight.');
    expect(r.kind === 'harm' || r.kind === 'skip').toBe(true);
  });
});
