#!/usr/bin/env node
// Render the social card from its source in brand/:
//   brand/og.html (over brand/og-scene.webp)  → public/og.png  (1200 × 630)
//
// The note pile behind it and the icons (public/favicon.png, public/apple-touch-icon.png)
// are Blender renders: see brand/notes.py.
//
// Run from apps/web:  node scripts/brand.mjs   (needs network for Google Fonts)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './chrome.mjs';

const root = resolve(import.meta.dirname, '..');
const url = (path) => pathToFileURL(resolve(root, path)).href;

const chrome = await launch();
try {
  await chrome.shoot({ url: url('brand/og.html'), file: resolve(root, 'public/og.png'), width: 1200, height: 630, settleMs: 2500 });
  console.log('ok   public/og.png');
} finally {
  await chrome.close();
}
