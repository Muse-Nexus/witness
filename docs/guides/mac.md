# Witness for Mac: pick up texts automatically

If your iPhone texts also arrive in Messages on your Mac, Witness for Mac can
notice ones that might be kind as they come in and send just those messages to
Witness, which keeps the kind ones. No taps, no shortcuts.

**Status: M2, a menu-bar app.** Witness for Mac is a small app that lives in
your menu bar, with a short setup. Download it below, or build it from source.
Photos favorites
and screenshots come in M3 (see the [roadmap](../../ROADMAP.md)). The
[iPhone Shortcut](iphone.md) needs no Mac at all.

## What it does, and what it doesn't

- It opens your Messages database **read-only**. It never changes, sends, or
  deletes anything in Messages.
- It looks only at **incoming** messages, after the last one it checked. It
  skips your own messages, reactions, retracted and empty messages. A new
  message waits three minutes before it is sent, so a text the sender unsends
  (Apple allows two minutes) is never kept.
- A local prefilter, using the same word lists as the Witness detector, drops
  anything that is clearly not kind (codes, business senders, and messages
  with no kind cue at all) before anything leaves your Mac.
- If you turn on **Look closer for everyday kindness** in your Witness settings,
  one-to-one messages with no kind cue are sent too (from version 0.2.3), so the
  AI check can look for kindness with no obvious words, like "saved you a plate".
  Only messages that arrive after you turned it on. Group chats, codes and
  businesses still stay on your Mac.
- It sends each remaining message on its own, never whole conversations, to
  Witness, where the full detector decides. Each one goes with the sender's
  phone number or email, when it was sent, the service (iMessage, SMS or
  RCS), whether the chat was direct or a group, and Messages' own ID for it,
  so nothing is kept twice.
- If you turn on **Keep the picture that came with kind words**, the picture
  someone sent with a kept message goes to your Witness too, after the words are
  kept: a smaller copy, without where or when it was taken. No other picture
  leaves your Mac.
- The menu bar shows **how it is doing**: connected or not, whether it can
  read Messages, and when it last checked. It never shows message text or who
  sent anything, and it does not count what it sent.

## Requirements

- macOS 14 or later.
- Messages on this Mac signed in with the Apple Account your texts arrive on,
  with **Messages in iCloud** or text message forwarding turned on, so texts
  appear here.
- A Witness **Mac key**: in Witness, open **Set up → Texts & photos** and, on
  the Mac card, choose **Create a Mac key**. It is named Mac in Witness
  Settings, so you can tell it apart from your phone's. It starts with
  `wit_dev_` and can only send things to Witness, never read them. It is shown
  once, so keep the page open until you have pasted it.
- To build it yourself (optional): Xcode 16 or later (Swift 6).

## Get the app

Download
[Witness-0.2.4.dmg](https://github.com/Muse-Nexus/witness/releases/download/mac-v0.2.4/Witness-0.2.4.dmg)
from the [Witness for Mac 0.2.4 release](https://github.com/Muse-Nexus/witness/releases/tag/mac-v0.2.4).
Version 0.2.1 corrects the upload disclosure before Messages access and in the
Contacts permission prompt. If you have 0.2.0, read the release notes before
updating. A completed setup resumes capture when Witness opens. Choose Pause
before Quit if you want to review Settings before choosing Resume.
It is signed with a Developer ID and notarized by Apple, so macOS lets it open.
The first time, macOS asks whether to open an app downloaded from the internet:
choose **Open**. Open the download and drag **Witness** into **Applications**,
then open Witness from Applications. (Keep it in Applications: Full Disk Access and start at
login are tied to where the app is.) The release lists its SHA-256 if you want
to check the file.

Or build it yourself:

```sh
git clone https://github.com/Muse-Nexus/witness.git
cd witness/apps/mac
scripts/build-app.sh
```

This makes `.build/Witness-0.2.4.dmg`. Open it and drag **Witness** into
**Applications**, then open Witness from Applications. (Keep it in
Applications: Full Disk Access and start at login are tied to where the app
is.)

An app you build yourself opens on your Mac without a warning. Without a
Developer ID of your own, the script signs it for this Mac only, and says so.

## Set it up

Version 0.2.3 includes guided steps, direct **Open Full Disk Access** and
**Show Witness in Finder** controls, and an explicit final **Start checking** /
**Save setup** action. Closing unfinished setup saves progress without starting
checking. Existing completed setups retain their settings and behavior.

Witness appears in the menu bar as an opening quotation mark, and a setup
window opens. Each step can be skipped and done later from **Settings…** in
the menu.

1. **Connect to your Witness.** The address is filled in
   (`https://witness.musenexus.studio`; change it if you host your own: the
   Mac card in Witness shows the address to paste). Paste your Mac key and
   choose **Check and save**. Witness checks the address and
   key before saving anything, and keeps the key in your Keychain, for that
   address only. If Witness cannot be reached just then, nothing is saved:
   choose **Check and save** again when you are online. If you do not have a
   key yet, **Open Witness to make a key** takes you to the right page. If
   your browser is not signed in to Witness, it asks you to sign in first,
   then brings you back there (open the sign-in link in the same browser).
2. **Let Witness read Messages.** Messages keeps your texts in a protected
   file, so macOS asks you to allow Full Disk Access:
   1. Choose **Open Full Disk Access**. It opens **Privacy & Security → Full
      Disk Access**.
   2. Turn on **Witness**. If it is not in the list, drag the Witness icon
      from the setup window into the list (or select **+** and choose it in
      Applications). **Show Witness in Finder** selects the running app.
   3. Back in the setup window, a check mark appears when access works. If
      macOS asks to quit and reopen Witness, or the screen offers **Relaunch
      Witness**, do that: macOS applies the change when the app opens again.
3. **Show who said it (optional).** Witness can look up the sender in your
   Contacts so a kept message shows their name. Your contacts stay on this
   Mac. Each message Witness sends already carries the sender's phone number
   or email; with names on, the name you saved for them goes with it too.
   macOS gives an app all of your contacts or none.
4. **Start with your Mac.** Turn on **Open Witness at login** if you want it
   to keep running after a restart. It is off unless you turn it on. If macOS
   asks you to approve it, **Allow it in System Settings** opens the right
   page.
5. **How far back to look.** The last 30 days, the last year (chosen for
   you) or everything. Witness looks through your messages from that time and
   sends the ones that might be kind, a few at a time. Everything else stays
   on your Mac. Your Witness keeps just the kind ones. You can choose a longer
   time later in **Settings…**: Witness then looks through only the older
   messages, once, and keeps nothing twice.

   On the same page, **Keep the picture that came with kind words** is off until
   you turn it on. It counts a picture in the same message, or one the same
   person sent right before or after it, within two minutes, in a one-to-one
   chat. Your own pictures, stickers and moving pictures are left alone.

Choose **Start checking** on the last step when the key and Messages access are ready,
or **Save setup** if you skipped either. Closing an unfinished window saves progress
and leaves checking off. The final screen shows what is missing and opens the step
that fixes it. Once ready, Witness checks a few seconds after new messages arrive
and every 10 minutes.

## See a message in its conversation

Witness keeps only the kind words. To see what was being said around them, open
Witness in a browser on this Mac, open the menu on a text and choose **See the
conversation**. (From version 0.2.4. Your browser may ask whether to open
Witness.) A small window shows the messages on either side, with a button that
opens the chat in Messages.

The window reads Messages on your Mac at that moment. Nothing in it is sent to
Witness or saved, and the link from the web page holds only the time the message
was sent. It works on the Mac that has your messages, not on a phone. For an
email, the menu offers **Find it in Gmail** instead, which searches your own
mailbox for the first few words.

## Day to day

Click the quotation mark in the menu bar to see how it is doing:

- **Check now** looks for new messages right away.
- **Pause** stops it until you choose **Resume**, even after a restart.
- **Open Witness** opens your Witness in the browser.
- **Settings…** opens any setup step again.

If Witness pauses by itself, the menu says why and offers the fix:

- **The key was not accepted** (for example, you disconnected it in
  Witness Settings): choose **Add a key** and paste a new one. Nothing is skipped.
- **Witness can't read Messages** (Full Disk Access was turned off): choose
  **Turn on Messages access**. It resumes by itself once access is back; it
  looks once a minute, so you do not need to open the menu.

If the menu says **The key is for a different address**, the saved address
changed after the key was saved, so Witness sends nothing. Choose **Add a
key** and save a key for the address you want.

## Stopping

Choose **Pause**, or **Quit Witness** in the menu. To stop for good, choose
**Disconnect** next to the key in Witness under **Settings → Assistants and devices**, turn off Full
Disk Access (and Contacts, if you allowed it) for Witness in System Settings,
and move Witness from Applications to the Trash. Its settings are in
`~/Library/Application Support/Witness`, and its key is in your login
Keychain as `studio.musenexus.witness`.

## Prefer Terminal?

The command-line tool `witness-mac` is still there, for scripts and servers.
See [apps/mac/README.md](../../apps/mac/README.md#the-command-line-tool). Use
the app or the command-line tool on one Mac, not both at once.

## For contributors

The package is `apps/mac` (Swift 6): the `WitnessMacCore` library, the
`WitnessMenuBar` app and the `witness-mac` tool. Tests build a synthetic
Messages database and synthetic message blobs in the test itself, and use
made-up contact cards. Never point tests or examples at a real Messages
database or address book. Run `swift test` in `apps/mac`.

If you are in crisis, call or text 988 (US) or visit
[findahelpline.com](https://findahelpline.com). Witness is not treatment.
