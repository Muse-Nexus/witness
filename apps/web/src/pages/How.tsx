import type { ReactNode } from 'react';
import { Link } from '../app/router';
import { Eyebrow } from '../components/Brand';
import { PublicPage } from '../components/Layout';
import { LINKS } from '../lib/links';
import { useTitle } from '../lib/useTitle';

/** The longer answer, for whoever wants it. The front page only shows the idea. */
const BEATS = [
  {
    title: 'It keeps the real things.',
    body: "Forward a kind email. Share a text or a screenshot. Witness keeps the other person's exact words, with who said them and when. If it is not sure, it puts the message in Maybe. You never have to look there, and nothing in Maybe is emailed to you.",
  },
  {
    title: 'It comes to you.',
    body: 'On the days and time you choose, Witness emails you one thing you kept. If you use an AI assistant, it can ask whether you would like to see one, and it shows you only if you say yes.',
  },
  {
    title: "It's yours.",
    body: 'Encrypted when stored, though not end-to-end, and shown only to you. Download or delete everything at any time. The code is open, so anyone can check how it works, or run their own Witness.',
  },
];

const SOURCES = [
  { name: 'Email', body: 'Forward a kind email any time, or set up one filter once, on a computer, and let it run.' },
  {
    name: 'Texts and screenshots',
    body: 'On iPhone, add the Witness shortcut once. Then share a text or a screenshot in two taps. On a Mac, Witness for Mac can pick up kind texts on its own. There is no Android app yet, but you can paste a message or bring in a chat.',
  },
  {
    name: 'Chats, meetings and voice memos',
    body: 'Bring in a WhatsApp, Instagram or Messenger chat, a meeting transcript, or a voice memo your phone wrote down. Your browser reads it, and only what you choose is kept.',
  },
  {
    name: 'Social media',
    body: 'Connect Social Fanout, and the kind comments and messages people leave on your accounts are kept too.',
  },
  { name: 'Photos', body: 'Keep the picture with the people who love you, as it is.' },
  {
    name: 'Your AI assistant',
    body: 'Works with AI tools that can connect to other apps, such as the Claude app, Claude Code and Codex. It asks before it shows you anything.',
  },
];

const QUESTIONS: { ask: string; answer: ReactNode }[] = [
  {
    ask: 'Is it like a smile file or a compliment jar?',
    answer:
      'Yes. A smile file, a praise folder, a jar of notes: somewhere to keep the kind things people have said. The difference is that Witness fills it from the messages you already get, and brings one back on the days you chose.',
  },
  {
    ask: 'Does it write affirmations?',
    answer:
      'No. Witness never writes or rewords anything. Everything it shows you was said by a real person, in their exact words.',
  },
  {
    ask: 'How do I save a text message?',
    answer:
      'On an iPhone, share the text or a screenshot to the Witness shortcut. On a Mac, Witness for Mac can find kind texts on its own. On any phone or computer, paste the words, or bring in an exported WhatsApp chat.',
  },
  {
    ask: 'Who can read what I keep?',
    answer: (
      <>
        In Witness, only you. It is encrypted when stored, though not end-to-end. The{' '}
        <Link to="/privacy">privacy page</Link> says where it lives and when any of it leaves.
      </>
    ),
  },
  {
    ask: 'What does it cost?',
    answer: (
      <>
        Nothing. Witness is free and open source, and you can{' '}
        <a href={LINKS.selfHost} rel="noopener noreferrer">
          run your own
        </a>
        .
      </>
    ),
  },
  {
    ask: 'What if I want to stop?',
    answer: 'Pause the emails, download everything, or delete everything, from Settings at any time.',
  },
];

export function How() {
  useTitle('/how');
  return (
    <PublicPage className="how-page">
      <section className="container how-page__top" aria-labelledby="how-title">
        <Eyebrow>How it works</Eyebrow>
        <h1 id="how-title" className="display-sm">
          Set it up once, on a good day.
        </h1>
        <p className="lede">
          On a hard day, opening an app can be too much. So you set Witness up once: connect your email and phone, and
          choose when it emails you. After that, it asks for nothing.
        </p>
        <ul className="beats">
          {BEATS.map((beat) => (
            <li key={beat.title} className="beat">
              <h2 className="beat__title">{beat.title}</h2>
              <p>{beat.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="band" aria-labelledby="sources-title">
        <div className="container band__grid">
          <div>
            <h2 id="sources-title" className="display-md">
              It works where people already reach you.
            </h2>
            <img className="band__photo" src="/img/keepsake-box.webp" alt="" width={1500} height={1000} loading="lazy" decoding="async" />
          </div>
          <ul className="sources">
            {SOURCES.map((source) => (
              <li key={source.name} className="sources__item">
                <h3 className="sources__name">{source.name}</h3>
                <p>{source.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section" aria-labelledby="questions-title">
        <div className="container">
          <h2 id="questions-title" className="display-md">
            Questions people ask.
          </h2>
          <dl className="questions">
            {QUESTIONS.map(({ ask, answer }) => (
              <div key={ask} className="questions__item">
                <dt>{ask}</dt>
                <dd>{answer}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="container how-page__end">
        <Link to="/signin" className="btn btn--primary">
          Start <span aria-hidden="true">→</span>
        </Link>
        <p className="crisis-callout">
          Witness is not treatment. If you are in crisis, call or text <a href="tel:988">988</a> in the US, or find a line
          near you at{' '}
          <a href={LINKS.crisisWorld} rel="noopener noreferrer">
            findahelpline.com
          </a>
          .
        </p>
      </div>
    </PublicPage>
  );
}
