import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test/render';

describe('How it works', () => {
  it('holds the longer answer: the beats, the sources and the questions', () => {
    renderApp('/how');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Set it up once, on a good day.');
    for (const name of ['It keeps the real things.', 'It comes to you.', "It's yours.", 'Email', 'Social media', 'Your AI assistant']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getByText('Who can read what I keep?')).toBeInTheDocument();
    expect(screen.getByText(/encrypted when stored, though not end-to-end\. The/)).toBeInTheDocument();
  });

  it('keeps the crisis line in the page, and a way to start', () => {
    renderApp('/how');
    expect(screen.getByRole('main')).toHaveTextContent('If you are in crisis, call or text 988');
    expect(screen.getAllByRole('link', { name: /^Start/ })[0]).toHaveAttribute('href', '/signin');
  });
});
