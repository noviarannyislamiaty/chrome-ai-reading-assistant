import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanBlocks, isBoilerplate, MAX_CHARS } from '../extension/lib/clean.js';
import { toMarkdown, markdownFilename } from '../extension/lib/markdown.js';
import { analyzeDocument } from '../extension/lib/pipeline.js';
import { articles, extractionFor } from './helpers.mjs';

test('cleanBlocks drops boilerplate, duplicates and short fragments; keeps headings separately', () => {
  const doc = cleanBlocks([
    { type: 'h1', text: 'A fictional story' },
    { type: 'p', text: 'We use cookies to improve this site for every visitor today.' },
    { type: 'p', text: 'By Jo' },
    { type: 'p', text: 'The first real paragraph of the article has enough words in it' },
    { type: 'p', text: 'The first real paragraph of the article has enough words in it' },
    { type: 'li', text: 'Share on social' },
  ]);
  assert.deepEqual(doc.headings, ['A fictional story']);
  assert.deepEqual(doc.paragraphs, ['The first real paragraph of the article has enough words in it.']);
  assert.equal(doc.title, 'A fictional story');
  assert.ok(isBoilerplate('Subscribe to our newsletter'));
});

test('cleanBlocks caps very long pages and flags truncation', () => {
  const para = 'This sentence is part of a very long fictional page about nothing much. '.repeat(20);
  const doc = cleanBlocks(Array.from({ length: 200 }, (_, i) => ({ type: 'p', text: `${i} ${para}` })));
  assert.ok(doc.truncated);
  assert.ok(doc.text.length <= MAX_CHARS + 200);
});

test('Markdown export contains every section, escapes markup and has a safe filename', async () => {
  const a = await analyzeDocument(extractionFor(articles()[1]));
  const md = toMarkdown(a, { notes: 'my *own* note', highlights: [{ selection: 'substrate', definition: 'shallow layer' }], date: new Date('2026-12-16T00:00:00Z') });
  for (const h of ['# Notes: ', '## Summary', '## Key points', '## Glossary', '## Highlights explained', '## My notes']) assert.ok(md.includes(h), h);
  assert.ok(md.includes('Saved: 2026-12-16'));
  assert.ok(md.includes('Flesch Reading Ease'));
  assert.equal(toMarkdown({ ...a, meta: { title: 'a <b>*x*</b>' } }).split('\n')[0], '# Notes: a \\<b\\>\\*x\\*\\</b\\>');
  assert.equal(markdownFilename("Velloran's Rooftop: A Test!"), 'notes-velloran-s-rooftop-a-test.md');
  assert.equal(markdownFilename(''), 'notes-page.md');
});
