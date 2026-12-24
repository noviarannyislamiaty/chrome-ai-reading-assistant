import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rouge1 } from '../extension/lib/rouge.js';
import { analyzeDocument } from '../extension/lib/pipeline.js';
import { articles, extractionFor } from './helpers.mjs';

test('rouge1 on a hand-computed example; empty page gives a clear message', async () => {
  const r = rouge1('the cat sat', 'the cat sat on the mat');
  assert.equal(r.precision, 1);
  assert.equal(r.recall, 0.5);
  assert.ok(Math.abs(r.f1 - 2 / 3) < 1e-12);
  assert.deepEqual(rouge1('', 'x'), { precision: 0, recall: 0, f1: 0 });
  const empty = await analyzeDocument({ title: 'Empty', blocks: [{ type: 'p', text: 'Hi' }] });
  assert.equal(empty.empty, true);
  assert.match(empty.warnings[0], /No readable article text/);
});

test('offline pipeline on every synthetic article: 3-sentence summary, sane stats, ROUGE-1 above a floor', async () => {
  for (const a of articles()) {
    const r = await analyzeDocument(extractionFor(a));
    assert.equal(r.provider, 'offline-textrank');
    assert.equal(r.summary.length, 3);
    assert.ok(r.stats.words > 250 && r.stats.words < 400);
    assert.ok(r.stats.fleschReadingEase > 30 && r.stats.fleschReadingEase < 80);
    assert.ok(r.glossary.length > 0 && r.keyPoints.length > 0);
    const f1 = rouge1(r.summary.join(' '), a.reference_summary).f1;
    assert.ok(f1 > 0.25, `${a.id} ROUGE-1 F1 ${f1}`);
  }
});

