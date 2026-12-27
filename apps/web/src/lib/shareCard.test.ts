import { describe, expect, it } from 'vitest';
import { shareLine, wrapWords } from './shareCard';

describe('a card as a picture', () => {
  const card = { quote: 'We saved you a seat.', fromName: 'Robin', occurredAt: Date.UTC(2026, 6, 4, 18) };

  it('leaves the name and the date off when asked', () => {
    expect(shareLine(card, false)).toMatch(/^Robin · /);
    expect(shareLine(card, true)).toBe('Someone who knows me');
    expect(shareLine({ ...card, own: true, fromName: null }, true)).toBe('Something I said');
  });

  it('breaks lines without dropping or changing a word', () => {
    const words = 'You made the whole drive fun.\nI keep telling everyone about it.';
    const lines = wrapWords(words, 12, (line) => line.length);
    expect(lines.join(' ')).toBe(words.replace('\n', ' '));
    expect(lines.every((l) => l.length <= 12)).toBe(true);
  });
});
