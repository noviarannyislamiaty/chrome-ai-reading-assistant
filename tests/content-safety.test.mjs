import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT, EXT, h, articles } from './helpers.mjs';
import { cleanBlocks } from '../extension/lib/clean.js';

const contentSrc = fs.readFileSync(path.join(EXT, 'content.js'), 'utf8');

test('content.js extracts the article from the current page only, skipping nav/aside/footer', () => {
  const body = h('body', {},
    h('nav', {}, h('p', {}, 'Home About Contact and many other navigation links here')),
    h('main', {},
      h('article', {},
        h('h1', {}, 'Fictional headline'),
        h('p', {}, 'First paragraph of the fictional article with plenty of words.'),
        h('aside', {}, h('p', {}, 'An aside that should not be part of the article text at all.')),
        h('p', {}, 'Second paragraph of the fictional article, also long enough.'),
        h('ul', {}, h('li', {}, 'A list item with several words inside it')),
      ),
    ),
    h('footer', {}, h('p', {}, 'Footer text that is long enough to look like a paragraph.')),
  );
  const doc = { title: 'Demo page', body, documentElement: { lang: 'en' }, querySelectorAll: (s) => body.querySelectorAll(s) };
  const ctx = { globalThis: {} };
  ctx.globalThis = ctx;
  vm.runInNewContext(contentSrc, ctx);
  const win = { location: { href: 'https://demo.invalid/a' }, getSelection: () => ({ toString: () => '  eutectic  ' }) };
  const out = JSON.parse(JSON.stringify(ctx.__readingAssistant.extractArticle(doc, win))); // copy out of the vm realm
  assert.deepEqual(out.blocks.map((b) => b.type), ['h1', 'p', 'p', 'li']);
  assert.ok(!out.blocks.some((b) => /aside|Footer|navigation/.test(b.text)));
  assert.equal(out.selection, 'eutectic');
  assert.equal(out.url, 'https://demo.invalid/a');
  assert.equal(out.lang, 'en');
});

test('not a scraper: content script and service worker make no network requests or link-following', () => {
  for (const f of ['content.js', 'background.js', 'popup.js', 'options.js']) {
    const src = fs.readFileSync(path.join(EXT, f), 'utf8');
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|chrome\.tabs\.create|location\.href\s*=/.test(src), `${f} has no network/navigation calls`);
  }
  // the only network call in the whole extension is the optional LLM provider
  const libFetch = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/fetchImpl\(|\bfetch\(/.test(fs.readFileSync(p, 'utf8'))) libFetch.push(path.relative(EXT, p));
  });
  walk(path.join(EXT, 'lib'));
  assert.deepEqual(libFetch, ['lib/providers/anthropic.js']);
});

test('no API key or secret is bundled anywhere in the project', () => {
  const offenders = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.name === 'node_modules' || e.name.endsWith('.png') || e.name.endsWith('.zip')) return;
    if (e.isDirectory()) walk(p);
    else if (/sk-ant-[A-Za-z0-9_-]{10,}/.test(fs.readFileSync(p, 'utf8'))) offenders.push(p);
  });
  walk(ROOT);
  assert.deepEqual(offenders, []);
});

test('demo HTML pages contain exactly the dataset articles (what you try in Chrome = what was evaluated)', () => {
  for (const a of articles()) {
    const html = fs.readFileSync(path.join(ROOT, 'demo', `${a.id}.html`), 'utf8');
    const article = html.match(/<article>([\s\S]*?)<\/article>/)[1];
    const paras = [...article.matchAll(/<p(?: class="[^"]*")?>([\s\S]*?)<\/p>/g)].map((m) => ({ type: 'p', text: m[1].replace(/&amp;/g, '&') }));
    assert.deepEqual(cleanBlocks(paras).paragraphs, a.paragraphs, a.id);
    assert.match(html, /fictional/i);
  }
});
