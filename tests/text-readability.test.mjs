import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitSentences, countSyllables, stem, contentTokens } from '../extension/lib/text.js';
import { textStats, fleschReadingEase, readabilityReport, readingTimeMinutes, easeLabel } from '../extension/lib/readability.js';

test('splitSentences keeps abbreviations, decimals and initials inside sentences', () => {
  const s = splitSentences('Dr. Vale measured 3.5 litres, e.g. in the north tank. Then J. R. Okon checked it! Was it right? Yes.');
  assert.deepEqual(s, ['Dr. Vale measured 3.5 litres, e.g. in the north tank.', 'Then J. R. Okon checked it!', 'Was it right?', 'Yes.']);
});

test('countSyllables, stem and contentTokens match hand-checked values', () => {
  const cases = { cat: 1, table: 2, reading: 2, assistant: 3, readability: 5, thermocline: 3, the: 1, cooperative: 4 };
  for (const [w, n] of Object.entries(cases)) assert.equal(countSyllables(w), n, w);
  assert.equal(stem('gardens'), 'garden');
  assert.equal(stem('stories'), 'story');
  assert.deepEqual(contentTokens('The gardens and the garden are green'), ['garden', 'garden', 'green']);
});

test('Flesch Reading Ease, reading time and empty-text handling', () => {
  // 6 words, 1 sentence, 6 syllables -> 206.835 - 1.015*6 - 84.6*1 = 116.145
  const st = textStats('The cat sat on the mat.');
  assert.deepEqual([st.words, st.sentences, st.syllables], [6, 1, 6]);
  assert.ok(Math.abs(fleschReadingEase(st) - 116.145) < 1e-9);
  assert.equal(easeLabel(116.145), 'Very easy');
  assert.equal(easeLabel(25), 'Very difficult');
  assert.equal(readingTimeMinutes(0), 0);
  assert.equal(readingTimeMinutes(50), 1);
  assert.equal(readingTimeMinutes(238 * 7), 7);
  const r = readabilityReport('');
  assert.equal(r.words, 0);
  assert.equal(r.fleschReadingEase, null);
});

