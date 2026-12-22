import { useEffect, useId, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useApi } from '../api/context';
import { Link } from '../app/router';
import { useSession } from '../app/session';
import { Eyebrow } from '../components/Brand';
import { AppPage } from '../components/Layout';
import { QuoteBody } from '../components/QuoteCard';
import { findKind, toImport, MAX_FOUND, type Found } from '../lib/bringIn/find';
import { readConversation, type Conversation } from '../lib/bringIn/read';
import { rememberName, whoIsMe, type Me } from '../lib/bringIn/who';
import { textOfFile, UnreadableFile } from '../lib/bringIn/zip';
import { fromDateInputValue } from '../lib/format';
import { LINKS } from '../lib/links';
import { noteColor } from '../lib/noteColor';
import { useTitle } from '../lib/useTitle';

/** Where each kind of file comes from. Kept short; the guide has the rest. */
const HOW: { title: string; steps: string[] }[] = [
  {
    title: 'WhatsApp',
    steps: [
      'Open the chat. On iPhone, tap the name at the top. On Android, open the menu, then More.',
      'Choose Export chat, without media, and save the file.',
      'If Export chat is missing, someone in the chat has turned it off.',
    ],
  },
  {
    title: 'Instagram, Messenger, LinkedIn',
    steps: [
      'In Instagram or Facebook settings, ask to download your information. Choose messages, in JSON format.',
      'In LinkedIn settings, ask for a copy of your data and choose messages.',
      'When it arrives, open the download and find one message file: message_1.json, or messages.csv.',
    ],
  },
  {
    title: 'Meetings',
    steps: ['Download the transcript, not the summary. Zoom, Teams, Meet, Otter and others can save one as .vtt, .srt or .txt.', 'You can also copy it and paste it here.'],
  },
  {
    title: 'Voice memos and calls',
    steps: [
      'On iPhone, open the recording in Voice Memos and view its transcript. A recorded call is in Notes.',
      'Copy the words, then paste them here. Witness never needs the sound.',
    ],
  },
];

interface Opened {
  conversation: Conversation;
  fileName?: string;
}

function Chooser({ onRead }: { onRead: (opened: Opened) => void }) {
  const id = useId();
  const [text, setText] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function read(value: string, fileName?: string) {
    const c = readConversation(value);
    if (c.said.length === 0) setError('There are no words in that one. Try another file, or paste the words.');
    else onRead({ conversation: c, ...(fileName ? { fileName } : {}) });
  }

  async function choose(file: File | null | undefined) {
    if (!file) return;
    setError(null);
    try {
      read(await textOfFile(file), file.name);
    } catch (err) {
      setError(err instanceof UnreadableFile ? err.message : 'That file could not be read. Try pasting the words.');
    }
  }

  return (
    <>
      <form
        className={dragging ? 'bring is-dragging' : 'bring'}
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setError(null);
          if (text.trim()) read(text);
          else setError('Choose a file, or paste the words first.');
        }}
        onDragOver={(e: DragEvent) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e: DragEvent) => {
          e.preventDefault();
          setDragging(false);
          void choose(e.dataTransfer.files[0]);
        }}
      >
        <div className="field">
          <label htmlFor={`${id}-text`}>Paste a chat or transcript, or drop a file here</label>
          <textarea id={`${id}-text`} rows={6} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="button-row">
          <button type="submit" className="btn btn--primary">
            Read it
          </button>
          <span className="add-box__file">
            <label htmlFor={`${id}-file`} className="btn btn--ghost file-button">
              Choose a file
            </label>
            <input
              id={`${id}-file`}
              className="visually-hidden"
              type="file"
              accept=".txt,.zip,.vtt,.srt,.json,.csv,text/plain,text/vtt,application/zip,application/json,text/csv"
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                // The same file can be chosen again after a fix.
                e.target.value = '';
              }}
            />
          </span>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
      <section className="bring__how" aria-labelledby={`${id}-how`}>
        <h2 id={`${id}-how`} className="source-card__title">
          Where to find it
        </h2>
        <ul className="bring__places">
          {HOW.map((h) => (
            <li key={h.title} className="bring__place">
              <h3 className="source-card__title">{h.title}</h3>
              <ul className="plain-steps">
                {h.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <p className="fine-print">
          <a href={LINKS.placesGuide} rel="noopener noreferrer">
            The guide
          </a>{' '}
          says more about each one.
        </p>
      </section>
    </>
  );
}

function firstWords(quote: string): string {
  const words = quote.trim().split(/\s+/);
  return words.slice(0, 5).join(' ') + (words.length > 5 ? '…' : '');
}

function Chosen({ opened, onAnother }: { opened: Opened; onAnother: () => void }) {
  const { conversation: c, fileName } = opened;
  const api = useApi();
  const { me: account } = useSession();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  // Null while it is not clear, and only then does the page ask.
  const [me, setMe] = useState<Me | null>(() => whoIsMe(c, { fileName, displayName: account.displayName, email: account.email }));
  const [label, setLabel] = useState(c.label);
  const [speaker, setSpeaker] = useState('');
  const [date, setDate] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState(false);

  // An app's own export says where it is from; a transcript, or a Meta download, does not.
  const unlabelled = c.transcribed || c.kind === 'meta';
  const undated = c.said.some((s) => s.at === null);
  // Whose words are whose must be settled first: their own are never shown as kind words to them.
  const asking = c.people.length > 0 && me === null;

  useEffect(() => heading.current?.focus(), [asking]);
  useEffect(() => {
    if (asking) {
      setFound(null);
      return;
    }
    const stop = new AbortController();
    void findKind(c, new Set(me?.name ? [me.name] : []), stop.signal).then((next) => {
      if (stop.signal.aborted) return;
      setFound(next);
      setTicked(new Set(next.filter((f) => f.sure).map((f) => f.id)));
    });
    return () => stop.abort();
  }, [c, me, asking]);

  function answer(name: string | null) {
    setMe({ name });
    if (!name) return;
    // Asked once: this browser remembers the name, and the account too if it had none.
    rememberName(name, true);
    if (!account.displayName) void api.updateMe({ displayName: name.slice(0, 80) }).catch(() => undefined);
  }

  function notMe() {
    if (me?.name) rememberName(me.name, false);
    setMe(null);
    setKept(false);
  }

  async function keep() {
    if (!found) return;
    setBusy(true);
    setError(null);
    const details = { label, speaker, at: date ? fromDateInputValue(date) : undefined };
    const done = new Set<string>();
    let blocked = false;
    try {
      // One at a time, so a stop part way leaves exactly the ones not kept yet.
      for (const f of found.filter((x) => ticked.has(x.id))) {
        const result = await api.bringIn(await toImport(c, f, details));
        // Only what is really in Witness leaves the page. A name typed here can change the answer.
        if (result.status === 'blocked') blocked = true;
        else if (result.status !== 'excluded') done.add(f.id);
      }
      if (done.size < ticked.size) {
        setError(
          blocked
            ? 'What is still ticked was not kept, because you chose never to save from that person.'
            : 'Witness did not keep what is still ticked. To keep it anyway, add the words yourself on Home.',
        );
      }
    } catch {
      setError('Some were not kept. The ones still here can be tried again.');
    } finally {
      setFound((current) => current?.filter((f) => !done.has(f.id)) ?? null);
      setTicked((current) => new Set([...current].filter((t) => !done.has(t))));
      setKept(done.size > 0);
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="bring__about">
        <h2 ref={heading} tabIndex={-1} className="bring__title">
          {asking ? 'Which one are you?' : 'What people said.'}
        </h2>
        {asking ? (
          <>
            <p>Witness could not tell from this one. It leaves out your own words, and remembers for next time.</p>
            <div className="button-row bring__people">
              {c.people.map((name) => (
                <button key={name} type="button" className="btn btn--ghost" onClick={() => answer(name)}>
                  {name}
                </button>
              ))}
              <button type="button" className="btn btn--quiet" onClick={() => answer(null)}>
                None of these
              </button>
            </div>
          </>
        ) : c.people.length > 0 ? (
          <p>
            {me?.name ? `Your own words are left out. You are ${me.name} here.` : 'Everyone here is shown.'}{' '}
            <button type="button" className="link-button" disabled={busy} onClick={notMe}>
              {me?.name ? 'Not you?' : 'Change'}
            </button>
          </p>
        ) : (
          <div className="field">
            <label htmlFor={`${id}-who`}>
              Who is speaking? <span className="optional">(optional)</span>
            </label>
            <input id={`${id}-who`} value={speaker} maxLength={200} autoComplete="off" onChange={(e) => setSpeaker(e.target.value)} />
            <p className="fine-print">Keep only what someone else said to you. Untick anything that is you talking.</p>
          </div>
        )}
        {!asking && (unlabelled || undated) && (
          <div className="bring__details">
            {unlabelled && (
              <div className="field">
                <label htmlFor={`${id}-label`}>Where it is from</label>
                <input id={`${id}-label`} value={label} maxLength={40} autoComplete="off" onChange={(e) => setLabel(e.target.value)} />
              </div>
            )}
            {undated && (
              <div className="field">
                <label htmlFor={`${id}-date`}>
                  When <span className="optional">(optional)</span>
                </label>
                <input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            )}
          </div>
        )}
      </div>

      <p className="form-status" role="status">
        {kept && (
          <>
            Kept. <Link to="/app">See them on Home</Link>
          </>
        )}
      </p>

      {!asking && !found && <p className="loading">Reading…</p>}

      {found && found.length > 0 && (
        <section className="stack" aria-label="What Witness found">
          <p>
            Tick what to keep. The rest is not sent or saved.{' '}
            {found.some((f) => f.sure)
              ? 'Witness ticked the ones it is sure about.'
              : c.people.length > 2
                ? 'In a group, only you know who something was said to, so nothing is ticked yet.'
                : 'Witness is not sure about these, so nothing is ticked yet.'}
            {found.length === MAX_FOUND && ' These are the newest.'}
          </p>
          <ul className="gallery" aria-label="Kind things people said">
            {found.map((f) => {
              const from = (f.said.from ?? speaker.trim()) || null;
              return (
                <li key={f.id} className="gallery__item">
                  <article className={ticked.has(f.id) ? 'quote-card is-chosen' : 'quote-card'} data-note={noteColor(from)}>
                    <QuoteBody
                      item={{
                        id: f.id,
                        quote: f.quote,
                        fromName: from,
                        occurredAt: f.said.at ?? (date ? (fromDateInputValue(date) ?? null) : null),
                        sourceLabel: label.trim() || c.label,
                        sourceType: 'import',
                        category: 'other',
                        mediaType: null,
                        edited: false,
                      }}
                    />
                    <label className="tick quote-card__tick">
                      <input
                        type="checkbox"
                        checked={ticked.has(f.id)}
                        disabled={busy}
                        aria-label={`Keep “${firstWords(f.quote)}” from ${from ?? 'Someone'}`}
                        onChange={(e) => {
                          const next = new Set(ticked);
                          if (e.target.checked) next.add(f.id);
                          else next.delete(f.id);
                          setTicked(next);
                        }}
                      />
                      <span aria-hidden="true">Keep</span>
                    </label>
                  </article>
                </li>
              );
            })}
          </ul>
          <div className="bring__keep">
            <button type="button" className="btn btn--primary" disabled={busy || ticked.size === 0} onClick={() => void keep()}>
              {busy ? 'Keeping…' : 'Keep what is ticked'}
            </button>
          </div>
        </section>
      )}

      {found && found.length === 0 && !kept && (
        <div className="empty">
          <p className="empty__title">Witness did not pick anything out of this one.</p>
          <p>
            It only knows some of the ways people are kind, so that says nothing about the chat. If you remember
            something, <Link to="/app">add the words yourself</Link>.
          </p>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button type="button" className="btn btn--quiet" onClick={onAnother} disabled={busy}>
          Choose a different one
        </button>
      </div>
    </div>
  );
}

export function BringIn() {
  useTitle('Bring in a chat or transcript');
  const [opened, setOpened] = useState<Opened | null>(null);
  return (
    <AppPage
      className="container bring-page"
      block="orange"
      top={
        <>
          <Eyebrow>Chats and transcripts</Eyebrow>
          <h1 className="display-sm">Bring in a chat or a transcript.</h1>
          <p className="lede">
            Witness reads it here, in your browser, and shows you the kind things people said. Only what you tick is sent
            to Witness. The rest never leaves this page.
          </p>
        </>
      }
    >
      {opened ? <Chosen opened={opened} onAnother={() => setOpened(null)} /> : <Chooser onRead={setOpened} />}
    </AppPage>
  );
}
