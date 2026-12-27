import { describe, expect, it, vi } from 'vitest';
import type { QuoteCardItem } from '../components/QuoteCard';
import { gmailSearch, isMac, whereItWasSaid } from './original';

const text: QuoteCardItem = {
  id: 'itm_1', quote: 'I am so proud of you.', fromName: 'Robin', own: false, occurredAt: 1_790_251_200_123, sourceLabel: 'iMessage',
  sourceType: 'text', category: 'other', mediaType: null, mediaUrl: null, edited: false,
} as QuoteCardItem;
const email = { ...text, sourceType: 'email', sourceLabel: 'Email', quote: 'Thank you for the class.\nThe kids still talk about the "volcano" you built with them that Friday.' } as QuoteCardItem;

describe('where a kept message was said', () => {
  it('opens the Mac app for a text, with a time and no words in the link', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const offer = whereItWasSaid(text, true)!;
    expect(offer.label).toBe('See the conversation');
    expect(offer.open()).toContain('0.2.4');
    expect(assign).toHaveBeenCalledWith('witness://conversation?at=1790251200123');
    vi.unstubAllGlobals();
  });

  it('is offered for a text only where Messages could have it', () => {
    expect(whereItWasSaid(text, false)).toBeNull();
    expect(whereItWasSaid({ ...text, occurredAt: null }, true)).toBeNull();
    expect(whereItWasSaid({ ...text, sourceLabel: 'WhatsApp' }, true)).toBeNull();
    expect(whereItWasSaid({ ...text, own: true }, true)).toBeNull();
    expect(whereItWasSaid({ ...text, sourceType: 'manual' }, true)).toBeNull();
    expect(isMac({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })).toBe(true);
    expect(isMac({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(false);
    expect(isMac({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', maxTouchPoints: 5 })).toBe(false);
  });

  it('searches the person’s own Gmail for an unbroken start of the words', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    expect(whereItWasSaid(email, false)!.label).toBe('Find it in Gmail');
    whereItWasSaid(email, false)!.open();
    expect(open).toHaveBeenCalledWith(gmailSearch(email.quote!), '_blank', 'noopener,noreferrer');
    expect(decodeURIComponent(gmailSearch(email.quote!).split('#search/')[1]!)).toBe('in:anywhere "you built with them that Friday."');
    expect(decodeURIComponent(gmailSearch('one two three four five six seven eight nine ten eleven').split('#search/')[1]!)).toBe('in:anywhere "one two three four five six seven eight nine ten"');
    open.mockRestore();
  });
});
