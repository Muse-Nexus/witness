/** Every ink on every note and block of colour, in both themes, at WCAG AA for small text (SPEC §4). Read from the real tokens. */
import { describe, expect, it } from 'vitest';
import tokens from './tokens.css?raw';

const PAPERS = ['coral', 'aqua', 'orange', 'yellow', 'seafoam', 'plain'].map((n) => `--note-${n}`);
const BLOCKS = ['coral', 'aqua', 'orange', 'yellow', 'seafoam'].map((n) => `--block-${n}`);
const INKS = ['--fg', '--note-muted', '--note-coral-ink', '--note-sea-ink'];

type Rgb = [number, number, number];

function parse(hex: string): Rgb {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** A button's hover tint: a little of its own ink over the paper. */
function tinted(ink: Rgb, paper: Rgb, share: number): Rgb {
  return ink.map((v, i) => v * share + paper[i]! * (1 - share)) as Rgb;
}

/** The colours one block sets. */
function block(start: RegExp): Record<string, string> {
  const at = tokens.search(start);
  expect(at).toBeGreaterThan(-1);
  const body = tokens.slice(tokens.indexOf('{', at) + 1, tokens.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]));
}

const THEMES = {
  light: block(/:root \{\s*color-scheme: light/),
  'dark (system)': block(/:root:not\(\[data-theme='light'\]\) \{/),
  'dark (chosen)': block(/:root\[data-theme='dark'\] \{/),
};

describe('words on colour', () => {
  it.each(Object.entries(THEMES))('%s: every ink reads on every paper, hovered too', (_name, colors) => {
    for (const paper of PAPERS) {
      for (const ink of INKS) {
        const [i, p] = [parse(colors[ink]!), parse(colors[paper]!)];
        expect(contrast(i, p), `${ink} on ${paper}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(i, tinted(i, p, 0.08)), `${ink} on ${paper}, hovered`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(Object.entries(THEMES))('%s: words read on every block of colour', (_name, colors) => {
    for (const under of BLOCKS) {
      for (const ink of ['--fg', '--block-muted']) {
        expect(contrast(parse(colors[ink]!), parse(colors[under]!)), `${ink} on ${under}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('has one dark theme, declared twice', () => {
    expect(THEMES['dark (system)']).toEqual(THEMES['dark (chosen)']);
  });
});
