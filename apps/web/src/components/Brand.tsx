import type { ReactNode } from 'react';
import { Link } from '../app/router';

/** "MUSE NEXUS" eyebrow over "Witness." with the coral period (SPEC §4). */
export function Wordmark({ to = '/', size = 'md' }: { to?: string; size?: 'md' | 'lg' }) {
  return (
    <Link to={to} className={`wordmark wordmark--${size}`} aria-label="Muse Nexus Witness, home">
      <span className="wordmark__studio" aria-hidden="true">
        Muse Nexus
      </span>
      <span className="wordmark__name" aria-hidden="true">
        Witness<span className="wordmark__dot">.</span>
      </span>
    </Link>
  );
}

/** A small label after the coral block cursor. */
export function Eyebrow({ children, tone, as: Tag = 'p' }: { children: ReactNode; tone?: 'seafoam'; as?: 'p' | 'span' | 'h2' }) {
  return <Tag className={tone ? `eyebrow eyebrow--${tone}` : 'eyebrow'}>{children}</Tag>;
}

/** The opening quotation mark that marks someone else's words. */
export function QuoteMark() {
  return (
    <span className="quote-mark" aria-hidden="true">
      “
    </span>
  );
}
