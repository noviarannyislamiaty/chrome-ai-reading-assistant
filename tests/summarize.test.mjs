import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageRank, summarize, extractKeyphrases, keyPoints, rankSentences } from '../extension/lib/summarize.js';
import { splitSentences } from '../extension/lib/text.js';
import { articles } from './helpers.mjs';

test('pageRank returns a probability vector and is symmetric on a symmetric graph', () => {
  const s = pageRank([[0, 1, 1], [1, 0, 1], [1, 1, 0]]);
  assert.ok(Math.abs(s.reduce((a, b) => a + b, 0) - 1) < 1e-6);
  assert.ok(Math.abs(s[0] - s[1]) < 1e-9 && Math.abs(s[1] - s[2]) < 1e-9);
  const star = pageRank([[0, 1, 1, 1], [1, 0, 0, 0], [1, 0, 0, 0], [1, 0, 0, 0]]);
  assert.ok(star[0] > star[1], 'hub ranks highest');
});

test('summary = k verbatim sentences in document order, deterministic; empty input is safe', () => {
  const text = articles()[0].paragraphs.join('\n');
  const all = splitSentences(text);
  const s1 = summarize(text, { sentences: 3 });
  const s2 = summarize(text, { sentences: 3 });
  assert.equal(s1.length, 3);
  assert.deepEqual(s1, s2);
  const idx = s1.map((s) => all.indexOf(s));
  assert.ok(idx.every((i) => i >= 0), 'extractive: every sentence exists in the source');
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
  assert.equal(summarize(text, { sentences: 5 }).length, 5);
  assert.deepEqual(rankSentences(''), []);
  assert.deepEqual(summarize('Too short.'), []);
});

test('keyphrases and key points are topical and grounded in article sentences', () => {
  const a = articles()[0];
  const text = a.paragraphs.join('\n');
  const phrases = extractKeyphrases(text, { top: 6 });
  assert.ok(phrases.includes('salt'), `got ${phrases}`);
  const kp = keyPoints(text, { top: 5 });
  assert.ok(kp.length >= 3);
  for (const k of kp) assert.ok(text.includes(k.sentence));
  assert.equal(new Set(kp.map((k) => k.sentence)).size, kp.length, 'no sentence reused');
});
