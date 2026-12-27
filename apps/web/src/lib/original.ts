/**
 * Where a kept message can be seen in its conversation: the place it already is. Witness keeps
 * only the words themselves, so the rest is never fetched by the server, shown here or kept.
 */
import type { QuoteCardItem } from '../components/QuoteCard';

/** Labels the Mac app gives the texts it sends (`MessageService.sourceLabel`). */
const FROM_MESSAGES = /^(iMessage|SMS|RCS|Messages)\b/;

export const isMac = (nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): boolean =>
  // An iPad says it is a Mac, but has a touch screen.
  /Macintosh/.test(nav.userAgent) && nav.maxTouchPoints < 2;

/** A Gmail search for the start of the words, in the person's own mailbox. */
export function gmailSearch(quote: string): string {
  // Gmail looks for a phrase in one line; a quotation mark would end it early.
  const line = quote.split(/[\n"“”]/).map((l) => l.trim()).reduce((longest, l) => (l.length > longest.length ? l : longest), '');
  const phrase = line.split(/\s+/).slice(0, 10).join(' ');
  return `https://mail.google.com/mail/#search/${encodeURIComponent(`in:anywhere "${phrase}"`)}`;
}

export const macLink = (occurredAt: number): string => `witness://conversation?at=${occurredAt}`;

/** What the card can offer, and what to say after it is chosen. Null when there is nowhere to go. */
export function whereItWasSaid(item: QuoteCardItem, onMac = isMac()): { label: string; open: () => string } | null {
  if (item.own) return null;
  if (item.sourceType === 'email' && item.quote) {
    const url = gmailSearch(item.quote);
    return {
      label: 'Find it in Gmail',
      open: () => {
        window.open(url, '_blank', 'noopener,noreferrer');
        return 'Gmail opens with a search for these words. If your mail is somewhere else, search for them there.';
      },
    };
  }
  if (item.sourceType === 'text' && item.occurredAt !== null && FROM_MESSAGES.test(item.sourceLabel) && onMac) {
    const url = macLink(item.occurredAt);
    return {
      label: 'See the conversation',
      open: () => {
        window.location.assign(url);
        return 'Witness for Mac shows it, read from Messages on this Mac. Nothing from the conversation comes here. If nothing opened, it needs version 0.2.4 or later.';
      },
    };
  }
  return null;
}
