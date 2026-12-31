import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test/render';

describe('Landing', () => {
  it('carries the Muse Nexus brand and the tagline', () => {
    renderApp('/');
    const home = screen.getAllByRole('link', { name: 'Muse Nexus Witness, home' });
    expect(home.length).toBeGreaterThan(0);
    expect(home[0]).toHaveTextContent('Muse Nexus');
    expect(home[0]).toHaveTextContent('Witness.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent("People tell you nice things all the time. Here’s proof.");
    expect(
      screen.getByText('Witness saves the kind things people say to you, and emails you one on the days you choose.'),
    ).toBeInTheDocument();
  });

  it('shows one message sent, kept and coming back, with the kept one labelled an example', () => {
    renderApp('/');
    for (const step of ['Someone says something kind.', 'Witness keeps it, word for word.', 'It comes back on a day you chose.']) {
      expect(screen.getByRole('heading', { name: step })).toBeInTheDocument();
    }
    const example = screen.getByRole('article', { name: /example/i });
    expect(example).toHaveTextContent('Example');
    // The same exact words each time: Witness never rewords anything, here either.
    const words = example.querySelector('blockquote p')!.textContent!;
    expect(document.querySelector('.bubble')).toHaveTextContent(words);
    expect(document.querySelector('.inbox')).toHaveTextContent(words);
  });

  it('shows eight made-up notes, and names the study behind the finding', () => {
    renderApp('/');
    const notes = within(screen.getByRole('list', { name: 'Eight made-up notes' })).getAllByRole('listitem');
    expect(notes).toHaveLength(8);
    expect(screen.getByRole('link', { name: /PNAS, 2019/ })).toHaveAttribute('href', 'https://doi.org/10.1073/pnas.1908369116');
  });

  it('stays short, and leaves the explaining to its own page', () => {
    renderApp('/');
    const words = document.querySelector('main')!.textContent!.trim().split(/\s+/).length;
    expect(words).toBeLessThan(260);
    for (const link of screen.getAllByRole('link', { name: 'How it works' })) expect(link).toHaveAttribute('href', '/how');
    expect(screen.queryByRole('link', { name: /try it/i })).not.toBeInTheDocument();
  });

  it('keeps the crisis line and the honest note in view', () => {
    renderApp('/');
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(
      "Made by Muse Nexus in Hawaiʻi · Open source (MIT) · If you're in crisis, call or text 988 (US) · findahelpline.com",
    );
    expect(screen.getByRole('heading', { name: 'Not therapy. Not crisis care.' })).toBeInTheDocument();
    const helplines = screen.getAllByRole('link', { name: 'findahelpline.com' });
    expect(helplines[0]).toHaveAttribute('href', 'https://findahelpline.com');
  });

  it('names the other Muse Nexus tools once, in the footer', () => {
    renderApp('/');
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent('Also from Muse Nexus: Social Fanout · Musa · ChorOS');
    expect(screen.getByRole('link', { name: 'Social Fanout' })).toHaveAttribute('href', 'https://socialfanout.com');
    expect(screen.getByRole('link', { name: 'Musa' })).toHaveAttribute('href', 'https://bookmusa.com');
    expect(screen.getByRole('link', { name: 'ChorOS' })).toHaveAttribute('href', 'https://choros.dev');
  });

  it('links to the source, safety, privacy and self-hosting docs', () => {
    renderApp('/');
    expect(screen.getAllByRole('link', { name: /GitHub/ })[0]).toHaveAttribute(
      'href',
      'https://github.com/Muse-Nexus/witness',
    );
    expect(screen.getAllByRole('link', { name: /Self-host/ })[0]).toHaveAttribute(
      'href',
      expect.stringContaining('docs/SELF_HOSTING.md'),
    );
    expect(screen.getAllByRole('link', { name: /^Start/ })[0]).toHaveAttribute('href', '/signin');
  });
});
