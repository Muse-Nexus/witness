import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { callsTo, renderApp } from '../test/render';
import { periodName } from './LookBack';

describe('Look back', () => {
  it('names a month and a year plainly', () => {
    expect(periodName('2026-12')).toBe('December 2026');
    expect(periodName('2026-01')).toBe('January 2026');
    expect(periodName('2026')).toBe('2026');
  });

  it('opens on the newest month and shows a whole year when asked', async () => {
    const { mock } = renderApp('/app/look-back');
    const pick = (await screen.findByLabelText('Month or year')) as HTMLSelectElement;
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`${periodName(pick.value)}, in their words.`);
    const year = pick.value.slice(0, 4);
    fireEvent.change(pick, { target: { value: year } });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`${year}, in their words.`));
    expect(callsTo(mock, 'GET', '/api/v1/items/look-back').length).toBeGreaterThan(1);
  });

  it('holds a card close and lets it go, with no number or score', async () => {
    const { mock } = renderApp('/app/look-back');
    const button = (await screen.findAllByRole('button', { name: /^Hold close/ }))[0]!;
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(button).toHaveTextContent('Held close');
    const patches = mock.calls.filter((c) => c.method === 'PATCH');
    expect(patches[0]?.body).toEqual({ held: true });
    expect(document.body.textContent).not.toMatch(/best of|top \d|score/i);
  });
});
