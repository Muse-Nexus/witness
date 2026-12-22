import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PAGE_META } from './pageMeta';
import { useTitle } from './useTitle';

function Page({ name }: { name: string }) {
  useTitle(name);
  return null;
}

const robots = () => document.head.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null;

afterEach(() => {
  document.head.innerHTML = '';
});

describe('useTitle', () => {
  it('leaves the head a page arrived with alone', () => {
    document.head.innerHTML = '<link rel="canonical" href="https://w.example.com/" data-head="/"><meta name="robots" content="index, follow" data-head="/">';
    render(<Page name="/" />);
    expect(document.title).toBe(PAGE_META['/'].title);
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://w.example.com/');
    expect(robots()).toBe('index, follow');
  });

  it('drops it on the way to another page, and keeps a personal page out of search', () => {
    document.head.innerHTML = '<link rel="canonical" href="https://w.example.com/" data-head="/"><meta name="description" content="Home" data-head="/">';
    const { rerender } = render(<Page name="/" />);
    rerender(<Page name="Settings" />);
    expect(document.title).toBe('Settings · Muse Nexus Witness');
    expect(document.head.querySelector('link[rel="canonical"], meta[name="description"]')).toBeNull();
    expect(robots()).toBe('noindex');
    rerender(<Page name="/privacy" />);
    expect(robots()).toBeNull();
  });
});
