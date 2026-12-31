#!/usr/bin/env node
// Turn the built web app into real pages, after `vite build` (part of `bun run build`):
//
//   /, /how, /safety, /privacy   their own words, title, description, link preview and structured data
//   /signin                      its own words, kept out of search
//   /app…, /check-email          an empty page the app fills in, kept out of search
//   404.html                     what any other address gets, with a 404 status
//   sitemap.xml, robots.txt      the public pages, and where the sitemap is
//
// Self-hosting a public instance: set WITNESS_SITE_URL to its address for the canonical links.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const work = join(root, 'node_modules/.prerender');
const SITE = (process.env.WITNESS_SITE_URL || 'https://witness.musenexus.studio').replace(/\/+$/, '');
const IMAGE_ALT = "Muse Nexus Witness. People tell you nice things all the time. Here’s proof. An example of a kept message on a paper note.";

await build({
  root,
  logLevel: 'warn',
  build: { ssr: 'src/prerender.tsx', outDir: work, emptyOutDir: true, sourcemap: false, copyPublicDir: false },
});
const { BRAND, LINKS, PAGE_META, PATHS, render } = await import(pathToFileURL(join(work, 'prerender.js')).href);

const shell = readFileSync(join(dist, 'index.html'), 'utf8');
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const urlOf = (path) => `${SITE}${path}`;

function replaceOnce(html, from, to) {
  if (html.split(from).length !== 2) throw new Error(`index.html should have exactly one ${from}`);
  return html.replace(from, () => to);
}

function structuredData(path, meta) {
  const studio = { '@type': 'Organization', '@id': `${LINKS.studio}/#organization`, name: 'Muse Nexus', url: LINKS.studio };
  const site = { '@type': 'WebSite', '@id': urlOf('/#website'), url: urlOf('/'), name: BRAND, alternateName: 'Witness', publisher: { '@id': studio['@id'] } };
  const page = { '@type': 'WebPage', '@id': `${urlOf(path)}#webpage`, url: urlOf(path), name: meta.title, description: meta.description, inLanguage: 'en', isPartOf: { '@id': site['@id'] } };
  const app = {
    '@type': 'WebApplication',
    '@id': urlOf('/#app'),
    name: BRAND,
    url: urlOf('/'),
    description: meta.description,
    image: urlOf('/og.png'),
    applicationCategory: 'LifestyleApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    license: LINKS.license,
    sameAs: [LINKS.repo],
    publisher: { '@id': studio['@id'] },
  };
  const graph = path === '/' ? [studio, site, page, app] : [studio, site, page];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

/** Marked with the page it is about, so the app can drop it when someone moves on (src/lib/useTitle.ts). */
function publicHead(path, meta) {
  const [title, description, url, image] = [meta.title, meta.description, urlOf(path), urlOf('/og.png')].map(escape);
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${url}" />`,
    '<meta name="robots" content="index, follow, max-image-preview:large" />',
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${escape(BRAND)}" />`,
    '<meta property="og:locale" content="en_US" />',
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:image" content="${image}" />`,
    '<meta property="og:image:type" content="image/png" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${escape(IMAGE_ALT)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<script type="application/ld+json">${structuredData(path, meta)}</script>`,
  ]
    .map((tag) => (tag.startsWith('<title>') ? tag : tag.replace(/^<\w+/, (open) => `${open} data-head="${escape(path)}"`)))
    .join('\n    ');
}

const privateHead = (title) => `<title>${escape(title)}</title>\n    <meta name="robots" content="noindex" />`;

function write(name, head, body, path) {
  if (/<script/i.test(body)) throw new Error(`${name}: the page came out with an inline script, which the content security policy refuses`);
  let html = replaceOnce(shell, '<title>Muse Nexus Witness</title>', head);
  html = replaceOnce(html, '<div id="root"></div>', body ? `<div id="root" data-page="${escape(path)}">${body}</div>` : '<div id="root"></div>');
  // Pages with words in them are the public ones, and those are always light (src/lib/theme.ts).
  if (body) {
    html = replaceOnce(html, '<html lang="en">', '<html lang="en" data-theme="light">');
    html = replaceOnce(html, 'name="color-scheme" content="light dark"', 'name="color-scheme" content="light"');
    html = replaceOnce(html, 'media="(prefers-color-scheme: dark)"', 'media="not all"');
  }
  const file = join(dist, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

const fileOf = (path) => (path === '/' ? 'index.html' : `${path.slice(1)}.html`);
for (const path of PATHS) {
  const meta = PAGE_META[path];
  if (meta) write(fileOf(path), publicHead(path, meta), await render(path), path);
  else if (path === '/signin') write(fileOf(path), privateHead(`Sign in · ${BRAND}`), await render(path), path);
  else write(fileOf(path), privateHead(BRAND), '', path);
}
write('404.html', privateHead(`Not found · ${BRAND}`), await render('/404'), '/404');

const pages = Object.keys(PAGE_META);
writeFileSync(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((path) => `  <url><loc>${urlOf(path)}</loc></url>`).join('\n')}\n</urlset>\n`,
);
writeFileSync(join(dist, 'robots.txt'), `${readFileSync(join(root, 'public/robots.txt'), 'utf8').trimEnd()}\n\nSitemap: ${urlOf('/sitemap.xml')}\n`);
rmSync(work, { recursive: true, force: true });
console.log(`✓ ${pages.length} public pages written out (${pages.join(', ')}), ${PATHS.length - pages.length} others kept out of search`);
