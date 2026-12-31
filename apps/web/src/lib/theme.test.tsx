import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { navigate } from '../app/router';
import { renderApp } from '../test/render';
import { applyThemeOverride } from './theme';

const theme = () => document.documentElement.dataset.theme;
const bar = () => document.head.querySelector('meta[name="theme-color"]')?.getAttribute('media');

beforeEach(() => {
  document.head.innerHTML = '<meta name="theme-color" content="#0f2f34" media="(prefers-color-scheme: dark)">';
});

afterEach(() => {
  applyThemeOverride('');
  delete document.documentElement.dataset.theme;
  document.head.innerHTML = '';
});

describe('theme', () => {
  it.each(['/', '/how', '/safety', '/privacy', '/signin', '/nowhere'])('%s is light whatever the device or the pin says', (path) => {
    applyThemeOverride('?theme=dark');
    renderApp(path);
    expect(theme()).toBe('light');
    expect(bar()).toBe('not all');
  });

  it('leaves the signed-in app to the device, also on the way in from a public page', async () => {
    renderApp('/');
    expect(theme()).toBe('light');
    act(() => navigate('/app'));
    await screen.findByRole('navigation', { name: 'Witness' });
    expect(theme()).toBeUndefined();
    expect(bar()).toBe('(prefers-color-scheme: dark)');
  });
});
