<p align="center">
  <a href="https://witness.musenexus.studio"><img src="apps/web/public/og.png" width="820" alt="Muse Nexus Witness. A witness to your life. Coloured paper notes, one with an example of a kept message."></a>
</p>

<h1 align="center">Muse Nexus Witness</h1>
<p align="center"><b>A witness to your life.</b></p>
<p align="center">Witness quietly keeps the real, kind things people say and do for you,<br>and emails you one on the days you choose.</p>

<p align="center">
  <a href="https://witness.musenexus.studio"><b>Open Witness</b></a> ·
  <a href="https://witness.musenexus.studio/try">Try it, no account</a> ·
  <a href="docs/guides">Guides</a> ·
  <a href="docs/SELF_HOSTING.md">Run your own</a> ·
  <a href="docs/SAFETY.md">Safety</a>
</p>

<p align="center">
  <a href="https://github.com/Muse-Nexus/witness/actions/workflows/ci.yml"><img src="https://github.com/Muse-Nexus/witness/actions/workflows/ci.yml/badge.svg?branch=main" alt="Checks on main"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f6067" alt="MIT license"></a>
  <a href="https://github.com/Muse-Nexus/witness/releases/tag/mac-v0.2.3"><img src="https://img.shields.io/badge/Witness%20for%20Mac-0.2.3-1f6067" alt="Witness for Mac 0.2.3"></a>
</p>

---

## Why it exists

Some days your mind tells a story that isn't true. On those days you are
unlikely to open an app and go looking for proof.

Witness keeps the receipts for you: the kind text, the thank-you email, the
photo with someone who loves you. It keeps them in the other person's exact
words, with who said it and when. Then it emails you one, on a schedule you
chose while you were doing well.

## How it works

1. **Connect once.** Forward email, add an iPhone Shortcut, run the Mac helper,
   bring in a WhatsApp chat or a transcript, or connect an AI assistant. After
   that, nothing needs your attention.
2. **It keeps the real things.** Witness checks each message against a public
   list of kind phrases, and keeps what is clearly kind, word for word. Anything
   it is not sure about waits quietly in Maybe, which is never emailed to you.
3. **It comes to you.** One thing you kept arrives by email, on your schedule.
   An AI assistant can ask first too, and shows it only after you say yes.
4. **It's yours.** Encrypted when stored (not end-to-end; see
   [Privacy](docs/PRIVACY.md)), open source, self-hostable. Download or delete
   everything at any time.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/screens/home-desktop-dark.png"><img src="docs/assets/screens/home-desktop-light.png" alt="The home screen: what is on, a box to add something, and kept things as coloured paper notes. All examples are made up."></picture>

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/screens/setup-desktop-dark.png"><img src="docs/assets/screens/setup-desktop-light.png" alt="Setup: forward the kind ones, with a private address to copy."></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/screens/settings-desktop-dark.png"><img src="docs/assets/screens/settings-desktop-light.png" alt="Settings: when Witness emails you, and a pause."></picture></td>
  </tr>
  <tr>
    <td align="center"><sub>Set it up once, one step at a time</sub></td>
    <td align="center"><sub>Choose the days, or pause it</sub></td>
  </tr>
</table>

## What it takes in

| From | How | Where it stands |
|---|---|---|
| Email | [Gmail](docs/guides/email-gmail.md), [Outlook](docs/guides/email-outlook.md) or [iCloud](docs/guides/email-icloud.md) forwarding | Gmail steps checked; Outlook and iCloud not yet tried on real accounts |
| iPhone texts, photos and screenshots | [a signed Shortcut](docs/guides/iphone.md), added in one tap | not yet tried on a device |
| Messages on a Mac | [Witness for Mac](docs/guides/mac.md), a menu-bar app | [0.2.3](https://github.com/Muse-Nexus/witness/releases/tag/mac-v0.2.3), signed and notarized |
| WhatsApp, Instagram, Messenger, LinkedIn | [bring in a chat](docs/guides/chats-meetings-social.md), read in your browser | new |
| Meetings and voice memos | [bring in a transcript](docs/guides/chats-meetings-social.md), read in your browser | new |
| Social comments and messages | [Social Fanout](docs/guides/chats-meetings-social.md#social-media-through-social-fanout) | new |
| Your AI assistant | [MCP](docs/guides/assistants.md): Claude, Claude Code, Codex and others | preview; the Claude apps connect by signing in |

Witness is new. A public preview runs at
[witness.musenexus.studio](https://witness.musenexus.studio), free and open to
anyone with an email address. Delivery by text message is planned; the
[roadmap](ROADMAP.md) has the rest.

## Quickstart

For development you need [Bun](https://bun.sh) 1.2.23 and
[Node.js](https://nodejs.org) 22 or later (Wrangler, which runs the Worker
locally, needs it).

```sh
git clone https://github.com/Muse-Nexus/witness.git
cd witness
bun install
bun run setup:dev   # once: a local key, MAILER=log and the local database
bun run dev         # then open http://localhost:8787
```

Sign-in links are printed in the terminal. Full deployment steps are in
[Self-hosting](docs/SELF_HOSTING.md). Guides for each source live in
[docs/guides](docs/guides/).

## Contribute

Witness is a mental-health support tool, so the product rules matter as much
as the code. Start with [Safety](docs/SAFETY.md), then
[Contributing](CONTRIBUTING.md) and a
[good first issue](https://github.com/Muse-Nexus/witness/labels/good%20first%20issue),
or say hi in [Discussions](https://github.com/Muse-Nexus/witness/discussions).
Use synthetic data only.

See also [Privacy](docs/PRIVACY.md), [Architecture](docs/ARCHITECTURE.md) and
[Security](SECURITY.md) for private vulnerability reports.

## If you are in crisis

Witness is not treatment and cannot help in an emergency. If you are in crisis,
call or text **988** in the US, or find a line near you at
[findahelpline.com](https://findahelpline.com).

## License

[MIT](LICENSE). Built by [Muse Nexus](https://musenexus.studio) (Mark Matthews) and
contributors. See [Notices](NOTICE.md).

Witness is free and stays free.

Also from Muse Nexus: [Social Fanout](https://socialfanout.com) (post once to every
social account from the AI you already use) · [Musa](https://bookmusa.com) (event and
tour booking) · [ChorOS](https://choros.dev) (shared memory and orchestration for AI agents).

<p align="center"><sub>Made by Muse Nexus in Hawaiʻi · Open source (MIT)</sub></p>
