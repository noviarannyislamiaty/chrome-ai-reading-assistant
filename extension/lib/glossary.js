// Offline glossary of "hard" terms and highlight-to-explain.
// Definitions are never invented: they are either a definitional sentence
// found in the article itself, or (clearly labelled) the sentence that uses the term.
import { splitSentences, words, countSyllables, contentTokens, STOPWORDS, stem } from './text.js';
import { readabilityReport } from './readability.js';

// A short list of long-but-everyday words that should not be called "hard".
const EVERYDAY = new Set((
  'everything everyone everybody something anything nothing community important information different ' +
  'government another together however children families family really usually actually remember ' +
  'beautiful afternoon tomorrow yesterday wonderful interesting understand experience especially ' +
  'probably possible example including following building buildings neighbourhood neighborhood ' +
  'residents resident summer winter morning evening anybody somebody whatever whenever ' +
  'eventually completely certainly particular original several various themselves ourselves ' +
  'teachers teacher students student classroom classrooms company everyday electricity temperature ' +
  'encouraging independent experiment experiments understanding comparison cooperative ' +
  'additional available certainly develop development difficult education environment equipment ' +
  'expensive evidence general generally history holiday hospital immediately individual industry ' +
  'material medicine minister organisation organization particularly percent political popular ' +
  'position population president property quality relationship responsible security similar ' +
  'situation society technology television traditional university vegetable volunteers volunteer ' +
  'average averaged fourth-grade secondary district districts reported compared'
).split(/\s+/));

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Difficulty score for a single word; 0 means "not hard". */
export function termDifficulty(word) {
  const w = word.toLowerCase().replace(/['\u2019]s$/, '');
  if (w.endsWith('ly') || w.includes("'")) return 0; // adverbs and contractions are rarely glossary material
  if (w.length < 7 || STOPWORDS.has(w) || EVERYDAY.has(w) || /\d/.test(w)) return 0;
  const syl = countSyllables(w);
  if (syl < 3) return 0;
  return syl + w.length / 4;
}

/**
 * Look for an in-text definition of `term`, e.g.
 *   "A thermocline is the layer where ..."  /  "eutectic (meaning ...)"
 *   "... the brine, which is ..."           /  "X refers to ..." / "X means ..."
 */
export function findDefinition(term, text) {
  const t = escapeRe(term);
  // allow one generic head noun after the term: "eutectic mixture, a blend ...", "photovoltaic panels, which are ..."
  const gap =
    '(?:\\s+(?:mixtures?|panels?|layers?|process(?:es)?|effects?|models?|systems?|devices?|methods?|approach(?:es)?|techniques?|materials?|cells?|compounds?))?';
  // ordered from most to least reliable; the first pattern that matches anywhere wins
  const patterns = [
    new RegExp(`\\b${t}s?\\s+(?:refers? to|means)\\s+(?:that\\s+)?([^.;]{8,180})`, 'i'),
    new RegExp(`\\b${t}s?\\s*\\((?:that is,?\\s*|i\\.e\\.,?\\s*|meaning\\s+|or\\s+)?([^)]{6,160})\\)`, 'i'),
    new RegExp(`\\b${t}s?${gap}\\s*,\\s*(?:which|that)\\s+(?:is|are|means?)\\s+([^.;,]{8,180})`, 'i'),
    new RegExp(`\\b${t}s?${gap}\\s*,\\s*meaning\\s+([^.;,]{8,180})`, 'i'),
    new RegExp(`\\b${t}s?${gap}\\s*(?:,|\\u2014|--)\\s*((?:an?|the)\\s+[^,.;\\u2014]{8,160})(?:[,.;\\u2014]|$)`, 'i'),
    new RegExp(`^(?:an?\\s+|the\\s+)?${t}s?\\s+(?:is|are)\\s+((?:an?|the)\\s+[^.;]{8,180})`, 'i'),
  ];
  const sentences = splitSentences(text);
  for (const re of patterns) {
    for (const sentence of sentences) {
      const m = sentence.match(re);
      if (m) return { definition: m[1].trim().replace(/\s+/g, ' ').replace(/^(?:an?|the)\s+/i, ''), source: 'article-definition', sentence };
    }
  }
  return null;
}

/** Glossary of the hardest distinct terms in the article. */
export function buildGlossary(text, { top = 8 } = {}) {
  const sentences = splitSentences(text);
  const seen = new Map(); // stem -> {term, score, count, firstSentence}
  sentences.forEach((s, si) => {
    const tokens = words(s);
    tokens.forEach((w, wi) => {
      // skip capitalised words mid-sentence: almost always proper nouns (people, places)
      if (wi > 0 && /^[A-Z]/.test(w)) return;
      const d = termDifficulty(w);
      if (!d) return;
      const lw = w.toLowerCase().replace(/['\u2019]s$/, '');
      const st = stem(lw);
      const prev = seen.get(st);
      if (prev) prev.count++;
      else seen.set(st, { term: lw, score: d, count: 1, firstSentence: si });
    });
  });
  // A term the author stops to define is, by the author's own judgement, a hard
  // term: those get a strong boost over merely long words.
  const ranked = [...seen.values()]
    .map((e) => {
      const def = findDefinition(e.term, text);
      return { ...e, def, score: e.score + Math.log(1 + e.count) + (def ? 6 : 0) };
    })
    .sort((a, b) => b.score - a.score || a.firstSentence - b.firstSentence)
    .slice(0, top);
  return ranked.map((e) => {
    const def = e.def;
    return {
      term: e.term,
      occurrences: e.count,
      definition: def ? def.definition : null,
      source: def ? def.source : 'context-only',
      context: def ? def.sentence : sentences[e.firstSentence],
    };
  });
}

/**
 * Offline "explain this highlight": in-article definition (if any), the
 * sentence it came from, related sentences by token overlap, and how hard the
 * highlighted passage reads.
 */
export function explainSelection(selection, text, { related = 2 } = {}) {
  const sel = String(selection ?? '').trim().replace(/\s+/g, ' ');
  if (!sel) return { selection: '', error: 'Nothing is highlighted. Select some text on the page first.' };
  const sentences = splitSentences(text);
  const lowerSel = sel.toLowerCase();
  const containing = sentences.find((s) => s.toLowerCase().includes(lowerSel)) || null;
  const isTerm = words(sel).length <= 4;
  const definition = isTerm ? findDefinition(sel, text) : null;
  const selTokens = new Set(contentTokens(sel));
  const rel = sentences
    .filter((s) => s !== containing)
    .map((s, i) => ({ s, i, score: contentTokens(s).filter((t) => selTokens.has(t)).length }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, related)
    .map((r) => r.s);
  const hardWords = [...new Set(words(sel).filter((w) => termDifficulty(w) > 0).map((w) => w.toLowerCase()))];
  return {
    selection: sel,
    kind: isTerm ? 'term' : 'passage',
    definition: definition ? definition.definition : null,
    inSentence: containing,
    related: rel,
    hardWords,
    readability: isTerm ? null : readabilityReport(sel),
    note: definition
      ? 'Definition taken from the article itself.'
      : 'No definition found in the article; showing where and how it is used. Enable the LLM provider for a plain-language explanation.',
  };
}
