# Chats, meetings, recordings and social media

Kind words turn up in more places than email and texts. There are three ways
to bring them to Witness:

| Way | Good for | Your part |
|---|---|---|
| [Bring one in](#bring-in-a-chat-or-a-transcript) | WhatsApp, Instagram, Messenger, LinkedIn, meeting transcripts, voice memos, recorded calls | Choose a file or paste the words, when you like |
| [Social Fanout](#social-media-through-social-fanout) | Comments and messages on your Facebook Page, Instagram and TikTok | Connect it once |
| [Your AI assistant](assistants.md#let-it-look-on-its-own) | Anything your assistant can already read: Slack, Zoom, Otter, Granola, notes | Turn on each place you want it to look |

## Bring in a chat or a transcript

Open **Home → Bring in a whole chat or a transcript** (or **Set up → Chats,
meetings & social**). Choose a file, drop it on the page, or paste the words.

**What happens to it.** Your browser reads it. No AI is involved, and the file
is never uploaded. Witness shows what it thinks people said that was kind, and
you tick what to keep. For each one you tick, only the kind part is sent, with
who said it, when, and where it is from. (Now and then the rules need the whole
message to reach the same words. Then that one message is sent, and only the
kind part is kept.)

**Which one is you.** Witness leaves out your own words. It works out which
person is you from the file, or from your account name or email. If it cannot
tell, it asks once and remembers. If it gets it wrong, choose **Not you?**

**Dates.** Some exports write dates that could mean two days (3/4 or 4/3).
When nothing in the file settles it, the date is left unknown rather than
guessed. You can add one.

It misses things, because it only knows some of the ways people are kind. If you
remember something it did not show, paste the words into **Add something** on
Home, and they are kept as they are.

### WhatsApp

1. Open the chat. On iPhone, tap the name at the top. On Android, open the
   menu, then **More**.
2. Choose **Export chat**, then **Without media**, and save the file.
3. Choose that file here. The .zip an iPhone makes works as it is.

If **Export chat** is missing, someone in that chat has turned on Advanced Chat
Privacy, and WhatsApp allows no export of it. WhatsApp gives other apps no way
to read your personal chats, so an export is the only full route. You can also
share a single message, or a screenshot of it, from your
[iPhone](iphone.md).

### Instagram and Messenger

In Instagram or Facebook settings, ask to download your information. Choose
messages, in **JSON** format. When it arrives, open the download and find the
folder for one person. Bring in the file called `message_1.json`.

### LinkedIn

In LinkedIn settings, ask for a copy of your data and choose messages. Bring in
`messages.csv`.

### Meetings

Bring in the **transcript**, never the summary. A summary is an app's words, and
Witness only keeps what a person really said.

It reads `.vtt` and `.srt` captions (Zoom, Teams and others), text with a name
and a time above each turn, and text written as `Name: words`. You can also copy
a transcript and paste it.

### Voice memos and recorded calls

Witness reads words, not sound. Your phone can turn a recording into words
itself:

- **iPhone voice memo:** open the recording in Voice Memos, view its transcript,
  select the words and copy them.
- **iPhone call recording:** it is saved in Notes, with a transcript you can
  copy.
- **Another recorder:** use its transcript, if it makes one.

Paste the words here and say who was speaking. (Not verified: the exact buttons
on every phone.)

Software that writes down speech can mishear, so anything from a transcript is
labeled **Written down from speech**. Before you record a call or a meeting,
check that everyone agrees. Many places require it.

## Social media, through Social Fanout

[Social Fanout](https://socialfanout.com) is another Muse Nexus tool. It holds
the permissions the networks ask for, so Witness does not need any of its own.

1. In Social Fanout, connect the accounts whose comments or messages you want.
   This needs its Pro plan.
2. In Witness, open **Settings → Social media** and paste your Social Fanout
   key.
3. Leave **Also look back** ticked to include the ones already there.

From then on, each new comment or message comes to Witness by itself. Kind ones
always wait in Maybe. Comments are public, and kind words from strangers are
often sales, so a person decides.

**What it covers:** comments and messages on Facebook Pages, comments and direct
messages on Instagram professional accounts, and comments on TikTok business
accounts, once each is connected in Social Fanout.

**What it does not cover yet:** personal Facebook and Instagram profiles (use
[a download](#instagram-and-messenger)), and replies on Threads, Bluesky, X,
LinkedIn, YouTube and Reddit.

**What happens to your key.** Witness uses it in that one request, to ask for
new comments and messages to be sent here, then forgets it. It is never stored.
Witness keeps only a secret that checks each delivery really came from Social
Fanout. It cannot post, reply or read your accounts.

**To stop,** choose **Disconnect**. Witness turns away anything that arrives
after that. Social Fanout may go on trying to send. To end that too, delete the
webhook there: `GET /v1/webhooks` lists it, and `DELETE /v1/webhooks/{id}`
removes it.
