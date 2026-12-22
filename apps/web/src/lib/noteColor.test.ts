import { describe, expect, it } from 'vitest';
import { NOTE_COLORS, noteColor } from './noteColor';

describe('noteColor', () => {
  it('gives one person the same paper every time, however the name is typed', () => {
    expect(noteColor('Priya Shah')).toBe(noteColor('  priya   shah '));
    expect(NOTE_COLORS).toContain(noteColor('Priya Shah'));
  });

  it('is plain when nobody knows who said it', () => {
    for (const none of [null, undefined, '', '   ']) expect(noteColor(none)).toBe('plain');
  });

  it('matches the email (apps/core/test/config-mail.test.ts has the same list)', () => {
    expect(['Dana', 'Dad', 'Noa', 'Priya Shah', 'Leilani Kaʻawa'].map(noteColor)).toEqual(['aqua', 'coral', 'seafoam', 'yellow', 'seafoam']);
  });
});
