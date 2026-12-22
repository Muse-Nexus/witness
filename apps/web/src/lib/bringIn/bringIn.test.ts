/** Chat exports and transcripts. Every person and message here is made up. */
import { MAX_TEXT_CHARS } from '@witness/detector';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_TEXT, findKind, toImport } from './find';
import { readConversation } from './read';
import { rememberName, whoIsMe } from './who';
import { textFromZip, textOfFile } from './zip';

const KIND = 'I am so proud of you for finishing that course. You worked so hard for it.';
const local = (y: number, m: number, d: number, h: number, min: number, s = 0) => new Date(y, m - 1, d, h, min, s).getTime();

describe('WhatsApp', () => {
  const ios = [
    '[13/03/2026, 21:04:11] Robin Example: \u200eMessages and calls are end-to-end encrypted.',
    `[13/03/2026, 21:04:15] Robin Example: ${KIND}`,
    '[13/03/2026, 21:05:02] Kai: Thank you for saying that',
    'It means a lot: really',
    '[14/03/2026, 08:00:00] Robin Example: \u200eimage omitted',
    '\u200e[14/03/2026, 08:01:00] Robin Example: \u200e<attached: 0001-PHOTO.jpg>',
    '[14/03/2026, 08:02:00] Robin Example: See you Sunday \u200e<This message was edited>',
  ].join('\r\n');

  it('reads an iPhone export: who, when and the exact words, across lines', () => {
    const c = readConversation(ios);
    expect([c.kind, c.label, c.transcribed]).toEqual(['whatsapp', 'WhatsApp', false]);
    expect(c.people).toEqual(['Robin Example', 'Kai']);
    expect(c.said).toEqual([
      { from: 'Robin Example', text: KIND, at: local(2026, 3, 13, 21, 4, 15) },
      { from: 'Kai', text: 'Thank you for saying that\nIt means a lot: really', at: local(2026, 3, 13, 21, 5, 2) },
      { from: 'Robin Example', text: 'See you Sunday', at: local(2026, 3, 14, 8, 2) },
    ]);
  });

  it('reads an Android export with a US date and a 12-hour clock', () => {
    const c = readConversation(
      ['12/22/26, 9:04\u202fPM - Messages and calls are end-to-end encrypted.', `12/22/26, 9:05\u202fPM - Robin: ${KIND}`, '12/23/26, 12:10\u202fAM - Kai: <Media omitted>', '12/23/26, 12:11\u202fAM - Kai: ok'].join('\n'),
    );
    expect(c.said).toEqual([
      { from: 'Robin', text: KIND, at: local(2026, 12, 22, 21, 5) },
      { from: 'Kai', text: 'ok', at: local(2026, 12, 23, 0, 11) },
    ]);
  });

  it('works out day or month first from the order when no number settles it', () => {
    // 3 April then 2 May: only day-first runs forward.
    const c = readConversation(['03/04/2026, 10:00 - Robin: hello', '02/05/2026, 10:00 - Kai: hi'].join('\n'));
    expect(c.said.map((s) => s.at)).toEqual([local(2026, 4, 3, 10, 0), local(2026, 5, 2, 10, 0)]);
  });

  it('leaves the date unknown when it could mean two days', () => {
    const c = readConversation(['03/04/2026, 10:00 - Robin: hello', '03/04/2026, 10:05 - Kai: hi'].join('\n'));
    expect(c.said.map((s) => s.at)).toEqual([null, null]);
  });

  it('reads the chat out of the zip an iPhone makes', async () => {
    for (const method of [0, 8] as const) {
      expect(await textFromZip(await zipOf([['photo.jpg', 'not text'], ['_chat.txt', ios]], method))).toBe(ios);
    }
    await expect(textFromZip(await zipOf([['photo.jpg', 'x']], 0))).rejects.toThrow(/no chat in that zip/);
    await expect(textFromZip(new TextEncoder().encode('PK not really a zip'))).rejects.toThrow(/could not be opened/);
  });
});

describe('other messages', () => {
  it('reads an Instagram or Messenger download, accents and emoji included', () => {
    const scrambled = (s: string) => String.fromCharCode(...new TextEncoder().encode(s));
    const c = readConversation(
      JSON.stringify({
        participants: [{ name: scrambled('Zoë') }, { name: 'Kai' }],
        messages: [{ sender_name: scrambled('Zoë'), timestamp_ms: 1767225600000, content: scrambled('Proud of you 💛') }, { sender_name: 'Kai', timestamp_ms: 1767225601000, photos: [] }],
      }),
    );
    expect(c.said).toEqual([{ from: 'Zoë', text: 'Proud of you 💛', at: 1767225600000 }]);
  });

  it('reads LinkedIn messages, with commas, quotes and line breaks inside', () => {
    const c = readConversation(
      'CONVERSATION ID,CONVERSATION TITLE,FROM,SENDER PROFILE URL,TO,DATE,SUBJECT,CONTENT,FOLDER\r\n1,,Robin Example,https://example.com,Kai,2026-02-03 04:05:06 UTC,,"You said ""yes"", and it\nchanged things",INBOX\r\n',
    );
    expect(c.kind).toBe('linkedin');
    expect(c.said).toEqual([{ from: 'Robin Example', text: 'You said "yes", and it\nchanged things', at: Date.UTC(2026, 1, 3, 4, 5, 6) }]);
  });

  it('reads a saved Zoom chat as typed words', () => {
    const c = readConversation(`09:12:33 From Robin Example to Everyone:\n\t${KIND}\n09:13:00 From Kai : thanks`);
    expect([c.kind, c.transcribed]).toEqual(['zoom-chat', false]);
    expect(c.said.map((s) => [s.from, s.text])).toEqual([['Robin Example', KIND], ['Kai', 'thanks']]);
  });
});

describe('transcripts', () => {
  const robin = { from: 'Robin Example', text: 'I am so proud of you. You did this.', at: null };

  it('reads Zoom and Teams captions, joining one person’s lines', () => {
    const zoom = 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\nRobin Example: I am so proud of you.\n\n2\n00:00:03.000 --> 00:00:05.000\nRobin Example: You did this.\n\n3\n00:00:05.000 --> 00:00:06.000\nKai: Thanks';
    const teams = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n<v Robin Example>I am so proud of you.</v>\n\n00:00:03.000 --> 00:00:05.000\n<v Robin Example>You did this.</v>';
    for (const text of [zoom, teams]) {
      const c = readConversation(text);
      expect([c.kind, c.transcribed]).toEqual(['transcript', true]);
      expect(c.said[0]).toEqual(robin);
    }
    expect(readConversation(zoom).people).toEqual(['Robin Example', 'Kai']);
  });

  it('drops caption styling, even broken, and gives back & and <3 as they were said', () => {
    const cue = (text: string) => readConversation(`WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n${text}`).said[0]!.text;
    expect(cue('<v Robin><c.loud>You &amp; me,</c> <00:00:02.000>I &lt;3 you</v>')).toBe('You & me, I <3 you');
    expect(cue('<v Robin>I <3 you')).toBe('I <3 you');
    expect(cue('<v Robin>&amp;lt;b&amp;gt;')).toBe('&lt;b&gt;');
    expect(cue('<v Robin><scr<b>ipt>hello')).not.toContain('<scr');
  });

  it('reads .srt, and leaves a line with no name without one', () => {
    const c = readConversation('1\n00:00:01,000 --> 00:00:03,000\nRobin Example: I am so proud of you. You did this.\n\n2\n00:00:04,000 --> 00:00:05,000\nWell done');
    expect(c.said).toEqual([robin, { from: null, text: 'Well done', at: null }]);
  });

  it('reads a name and a time, then the words below', () => {
    const c = readConversation('Robin Example  0:03\nI am so proud of you.\nYou did this.\n\nKai  0:12\nThank you.');
    expect(c.said).toEqual([robin, { from: 'Kai', text: 'Thank you.', at: null }]);
  });

  it('reads "Name: words", with or without a time', () => {
    expect(readConversation('Them: I am so proud of you. You did this.\nMe: Thanks.').people).toEqual(['Them', 'Me']);
    expect(readConversation('[00:00:03] Robin Example: I am so proud of you. You did this.\n[00:00:09] Kai: Thanks.').said[0]).toEqual(robin);
  });

  it('splits words with no names only between sentences, and changes none of them', () => {
    const text = Array.from({ length: 40 }, (_, i) => `This is made-up sentence number ${i} of a voice memo.`).join(' ');
    const c = readConversation(text);
    expect([c.kind, c.people]).toEqual(['text', []]);
    expect(c.said.length).toBeGreaterThan(3);
    for (const s of c.said) expect(text).toContain(s.text);
    expect(c.said.map((s) => s.text).join(' ')).toBe(text);
  });

  it('does not take an ordinary note for a conversation', () => {
    expect(readConversation('Shopping: milk\nCall the bank before noon\nPick up the parcel\nWater the plants\nBook the dentist\nTidy the desk').people).toEqual([]);
  });
});

describe('finding kind words', () => {
  const chat = readConversation(['13/03/2026, 10:00 - Robin: ' + KIND, `13/03/2026, 10:01 - Kai: ${KIND}`, '13/03/2026, 10:02 - Robin: See you at noon', '14/03/2026, 10:02 - Robin: Not sure I ever said it, but thanks for being there.'].join('\n'));

  it('never offers the person their own words', async () => {
    const found = await findKind(chat, new Set(['Kai']));
    expect(found.map((f) => [f.said.from, f.sure])).toEqual([['Robin', false], ['Robin', true]]);
    for (const f of found) expect(f.said.text).toContain(f.quote);
  });

  it('makes the same id for the same words each time, and says when speech was written down', async () => {
    const [, sure] = await findKind(chat, new Set(['Kai']));
    const details = { label: ' Family chat ', speaker: '', at: undefined };
    const once = await toImport(chat, sure!, details);
    expect(once).toEqual(await toImport(chat, sure!, { ...details, label: 'WhatsApp' }).then((t) => ({ ...t, sourceLabel: 'Family chat' })));
    expect(once).toMatchObject({ sourceType: 'import', reviewed: true, text: KIND, fromName: 'Robin', sourceLabel: 'Family chat' });
    expect(once).not.toHaveProperty('transcribed');

    const memo = readConversation(KIND);
    const [f] = await findKind(memo, new Set());
    expect(await toImport(memo, f!, { label: '', speaker: 'Aunty Leilani', at: 5 })).toMatchObject({ fromName: 'Aunty Leilani', occurredAt: 5, sourceLabel: 'Transcript', transcribed: true });
  });

  it('sends only the kind part of a longer message', async () => {
    const c = readConversation(`13/03/2026, 10:00 - Robin: The plumber comes at four on Thursday. ${KIND} Can you bring the ladder back?\n13/03/2026, 10:01 - Kai: ok`);
    const [f] = await findKind(c, new Set(['Kai']));
    const { text } = await toImport(c, f!, { label: '', speaker: '', at: undefined });
    expect(text).toBe(f!.quote);
    expect(text).not.toMatch(/plumber|ladder/);
  });

  it('uses the detector’s own limit', () => {
    expect(MAX_TEXT).toBe(MAX_TEXT_CHARS);
  });
});

describe('knowing which one is you', () => {
  const chat = (...names: string[]) => readConversation(names.map((n, i) => `13/03/2026, 10:0${i} - ${n}: hello`).join('\n'));
  const nobody = { email: 'someone@example.com' };
  beforeEach(() => localStorage.clear());

  it('reads it from the file: a WhatsApp export is named after the other person', () => {
    const c = chat('Robin Example', 'Kai 🌺');
    expect(whoIsMe(c, { ...nobody, fileName: 'WhatsApp Chat with Robin Example.txt' })).toEqual({ name: 'Kai 🌺' });
    expect(whoIsMe(c, { ...nobody, fileName: 'WhatsApp Chat - Robin Example.zip' })).toEqual({ name: 'Kai 🌺' });
    expect(whoIsMe(c, { ...nobody, fileName: '_chat.txt' })).toBeNull();
    // Only they wrote: there is nobody to leave out.
    expect(whoIsMe(chat('Robin Example'), { ...nobody, fileName: 'WhatsApp Chat with Robin Example.txt' })).toEqual({ name: null });
  });

  it('reads it from Me, a Meta title, or being in every LinkedIn conversation', () => {
    expect(whoIsMe(readConversation('Them: hello there.\nMe: Hi.'), nobody)).toEqual({ name: 'Me' });
    const meta = { title: 'Zoë', participants: [{ name: 'Zoë' }, { name: 'Kai' }], messages: [{ sender_name: 'Zoë', content: 'hi', timestamp_ms: 1 }, { sender_name: 'Kai', content: 'hi', timestamp_ms: 2 }] };
    expect(whoIsMe(readConversation(JSON.stringify(meta)), nobody)).toEqual({ name: 'Kai' });
    const row = (id: number, from: string, to: string) => `${id},,${from},,${to},2026-02-03 04:05:06 UTC,,hello,INBOX`;
    const csv = ['CONVERSATION ID,CONVERSATION TITLE,FROM,SENDER PROFILE URL,TO,DATE,SUBJECT,CONTENT,FOLDER', row(1, 'Robin', 'Kai'), row(1, 'Kai', 'Robin'), row(2, 'Sam', 'Kai')].join('\n');
    expect(whoIsMe(readConversation(csv), nobody)).toEqual({ name: 'Kai' });
  });

  it('matches the account name or email, fully or by first name', () => {
    const c = chat('Robin', 'Kai', 'Sam');
    expect(whoIsMe(c, { ...nobody, displayName: 'Kai Example' })).toEqual({ name: 'Kai' });
    expect(whoIsMe(c, { email: 'kai.example+x@example.com' })).toEqual({ name: 'Kai' });
    expect(whoIsMe(chat('Robin', 'Kai Example'), { email: 'kaiexample@example.com' })).toEqual({ name: 'Kai Example' });
  });

  it('asks rather than guess when two people fit, or none does', () => {
    const two = chat('Kai', 'Kai E.', 'Robin');
    expect(whoIsMe(two, { ...nobody, displayName: 'Kai Example' })).toBeNull();
    expect(whoIsMe(chat('Kai Other', 'Robin'), { ...nobody, displayName: 'Kai Example' })).toBeNull();
    expect(whoIsMe(chat('Speaker 1', 'Speaker 2'), nobody)).toBeNull();
  });

  it('remembers a name it was told, until told otherwise', () => {
    const c = chat('Robin', 'Sunny');
    rememberName('Sunny', true);
    expect(whoIsMe(c, nobody)).toEqual({ name: 'Sunny' });
    rememberName('Sunny', false);
    expect(whoIsMe(c, nobody)).toBeNull();
  });
});

describe('files', () => {
  it('points sound and PDFs to the words instead', async () => {
    await expect(textOfFile(new File(['x'], 'memo.m4a'))).rejects.toThrow(/copy it, and paste it here/);
    expect(await textOfFile(new File([KIND], 'memo.txt'))).toBe(KIND);
  });
});

async function squeeze(raw: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const pack = new CompressionStream('deflate-raw');
  const writer = pack.writable.getWriter();
  void writer.write(raw).then(() => writer.close());
  return new Uint8Array(await new Response(pack.readable).arrayBuffer());
}

/** A small zip, written by hand. */
async function zipOf(files: [string, string][], method: 0 | 8): Promise<Uint8Array> {
  const out: number[] = [];
  const central: number[] = [];
  const u16 = (n: number) => [n & 255, (n >> 8) & 255];
  const u32 = (n: number) => [...u16(n & 65535), ...u16(n >>> 16)];
  for (const [name, text] of files) {
    const raw = new TextEncoder().encode(text);
    const data = method === 8 ? await squeeze(raw) : raw;
    const n = new TextEncoder().encode(name);
    const shared = [...u16(20), ...u16(0), ...u16(method), ...u32(0), ...u32(0), ...u32(data.length), ...u32(raw.length), ...u16(n.length), ...u16(0)];
    central.push(...u32(0x02014b50), ...u16(20), ...shared, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(out.length), ...n);
    out.push(...u32(0x04034b50), ...shared, ...n, ...data);
  }
  const at = out.length;
  return Uint8Array.from([...out, ...central, ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(central.length), ...u32(at), ...u16(0)]);
}
