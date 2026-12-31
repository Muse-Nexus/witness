import { Link } from '../app/router';
import { Eyebrow } from '../components/Brand';
import { PublicPage } from '../components/Layout';
import { ExampleCard, type QuoteCardItem } from '../components/QuoteCard';
import { LINKS } from '../lib/links';
import { noteColor } from '../lib/noteColor';
import { useTitle } from '../lib/useTitle';

// The front page shows the idea; /how explains it. Keep it short.

// Fictional. Shown only as a labelled example.
const EXAMPLE: QuoteCardItem = {
  id: 'example',
  quote: 'Those Sunday calls last winter got me through. Thank you.',
  fromName: 'Noa',
  occurredAt: Date.UTC(2026, 0, 12),
  sourceLabel: 'iMessage',
  sourceType: 'text',
  category: 'gratitude',
  mediaType: null,
  mediaUrl: null,
  edited: false,
};

// Fictional too. Each sits on its person's paper, like any note: nothing marks the rough one,
// because the point is that nothing has to. (No orange paper here: the band behind is orange.)
const NOTES = [
  { from: 'Ben', words: 'You made my whole week.' },
  { from: 'Theo', words: 'So glad you were there.' },
  { from: 'Dana', words: 'I trust you with this.' },
  { from: 'Noa', words: 'Best soup I ever had.' },
  { from: 'Mia', words: 'You could have done better.' },
  { from: 'Dad', words: 'You always make me laugh.' },
  { from: 'Eli', words: 'Thank you for listening.' },
  { from: 'Jo', words: 'I learned that from you.' },
];

export function Landing() {
  useTitle('/');
  return (
    <PublicPage className="landing">
      <section className="hero" aria-labelledby="hero-title">
        {/* Decorative: blank notes drifting onto a pile. Nothing in it is anyone's words. */}
        <picture className="hero__picture">
          <source media="(max-width: 900px)" srcSet="/img/hero-small.webp" width={900} height={900} />
          <img src="/img/hero.webp" alt="" width={2000} height={1125} fetchPriority="high" />
        </picture>
        <div className="container">
          <div className="hero__text">
            <Eyebrow>Muse Nexus Witness · Free</Eyebrow>
            <h1 id="hero-title" className="display">
              People tell you nice things all the time. <span className="hero__line">Here’s proof.</span>
            </h1>
            <p className="lede hero__lede">
              Witness saves the kind things people say to you, and emails you one on the days you choose.
            </p>
            <div className="button-row">
              <Link to="/signin" className="btn btn--primary">
                Start <span aria-hidden="true">→</span>
              </Link>
              <Link to="/how" className="btn btn--ghost">
                How it works
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* One made-up message, three times: as it was sent, as it is kept, as it comes back. */}
      <section id="how" className="section" aria-label="What Witness does">
        <ol className="container story">
          <li className="story__step">
            <div className="story__scene" aria-hidden="true">
              <p className="bubble">
                <span className="bubble__who">Noa</span>
                {EXAMPLE.quote}
              </p>
            </div>
            <h2 className="story__title">Someone says something kind.</h2>
          </li>
          <li className="story__step">
            <div className="story__scene">
              <ExampleCard item={EXAMPLE} />
            </div>
            <h2 className="story__title">Witness keeps it, word for word.</h2>
          </li>
          <li className="story__step">
            <div className="story__scene" aria-hidden="true">
              <div className="inbox">
                <p className="inbox__top">
                  <span>Witness</span>
                  <span>Tue 8:30 AM</span>
                </p>
                <p className="inbox__subject">Something you kept, for Tuesday</p>
                <p className="inbox__words">“{EXAMPLE.quote}”</p>
              </div>
            </div>
            <h2 className="story__title">It comes back on a day you chose.</h2>
          </li>
        </ol>
      </section>

      <section className="band" aria-labelledby="science-title">
        <div className="container science">
          <h2 id="science-title" className="display-md">
            Seven kind notes. One rough one. Which one sticks?
          </h2>
          <ul className="science__notes" aria-label="Eight made-up notes">
            {NOTES.map((note) => (
              <li key={note.from} className="science__note" data-note={noteColor(note.from)}>
                {note.words}
              </li>
            ))}
          </ul>
          <div className="science__fact">
            <p className="science__finding">It’s not just you.</p>
            <p>
              Researchers showed good and bad news to 1,156 people in 17 countries. On average, their bodies reacted more
              to the bad.
            </p>
            <p className="science__source">
              <a href={LINKS.negativityStudy} rel="noopener noreferrer">
                Soroka, Fournier and Nir, PNAS, 2019
              </a>
            </p>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="why-title">
        <div className="container why">
          <img className="why__photo" src="/img/keepsake-box.webp" alt="" width={1500} height={1000} loading="lazy" decoding="async" />
          <div className="why__body">
            <h2 id="why-title" className="display-md">
              Your mind keeps the bad. Witness keeps the good.
            </h2>
            <p>
              It was happening to me, so I made Witness to improve that ratio. My story is everybody’s story.
            </p>
            <p className="why__who">Mark, who made it</p>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="not-title">
        <div className="container honest">
          <h2 id="not-title" className="display-sm">
            Not therapy. Not crisis care.
          </h2>
          <div className="honest__body">
            <p className="crisis-callout">
              If you are in crisis, call or text <a href="tel:988">988</a> in the US, or find a line near you at{' '}
              <a href={LINKS.crisisWorld} rel="noopener noreferrer">
                findahelpline.com
              </a>
              .
            </p>
            <p>
              What you keep is encrypted when stored, though not end-to-end. <Link to="/privacy">Privacy</Link> and{' '}
              <Link to="/safety">Safety</Link> say the rest.
            </p>
          </div>
        </div>
      </section>
    </PublicPage>
  );
}
