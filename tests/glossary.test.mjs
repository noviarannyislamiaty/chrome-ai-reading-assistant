import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDefinition, buildGlossary, explainSelection, termDifficulty } from '../extension/lib/glossary.js';
import { articles } from './helpers.mjs';

test('findDefinition recognises appositive, "meaning", "refers to" and "X is a" patterns', () => {
  assert.equal(findDefinition('thermocline', 'Engineers watch the thermocline, the boundary layer between hot and cool water.').definition, 'boundary layer between hot and cool water');
  assert.equal(findDefinition('hygroscopic', 'The salt is hygroscopic, meaning it absorbs water from air.').definition, 'it absorbs water from air');
  assert.equal(findDefinition('albedo', 'Albedo refers to how much light a surface reflects.').definition, 'how much light a surface reflects');
  assert.equal(findDefinition('conceptual model', 'A conceptual model is a mental picture of why a rule works.').definition, 'mental picture of why a rule works');
  assert.equal(findDefinition('banana', 'Nothing to see here at all.'), null);
});

test('glossary ranks author-defined hard terms first and never invents definitions', () => {
  const a = articles()[0];
  const text = a.paragraphs.join('\n');
  const g = buildGlossary(text, { top: 8 });
  const terms = g.map((x) => x.term);
  for (const t of ['eutectic', 'thermocline', 'hygroscopic', 'photovoltaic', 'intermittency']) assert.ok(terms.includes(t), t);
  for (const entry of g) {
    if (entry.definition) assert.ok(text.includes(entry.definition), `definition comes from text: ${entry.term}`);
    else assert.equal(entry.source, 'context-only');
  }
  assert.equal(termDifficulty('beautifully'), 0, 'adverbs are not glossary material');
  assert.equal(termDifficulty('cat'), 0);
});

test('explainSelection: term, passage and empty selection', () => {
  const text = articles()[2].paragraphs.join('\n');
  const term = explainSelection('equivalence', text);
  assert.equal(term.kind, 'term');
  assert.match(term.definition, /two fractions/);
  const passage = explainSelection('Classes were not randomly assigned, the teachers who volunteered for folding may have been unusually motivated', text);
  assert.equal(passage.kind, 'passage');
  assert.ok(passage.readability.words > 10);
  assert.ok(passage.inSentence.startsWith('Classes were not randomly assigned'));
  assert.match(explainSelection('   ', text).error, /Nothing is highlighted/);
});
