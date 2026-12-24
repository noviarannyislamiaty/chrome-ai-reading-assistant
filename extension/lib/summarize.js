// Offline, deterministic extractive summarizer (TextRank, Mihalcea & Tarau 2004)
// plus a word-graph keyphrase extractor. Plain JS, no dependencies.
import { splitSentences, contentTokens, words, stem, STOPWORDS } from './text.js';

// Frequent verbs and vague words that make poor keyphrase heads.
const PHRASE_STOP = new Set(
  'means mean meaning include includes including become becomes plans plan says reported report ' +
  'came come comes went goes kept keep keeps took take takes gave give gives found find finds ' +
  'noticed notice called call want wants need needs seem seems simply really actually fell rose ' +
  'percent roughly about around nearly'.split(' '),
);

/** Power-iteration PageRank on a weighted, undirected adjacency matrix. */
export function pageRank(matrix, { damping = 0.85, tol = 1e-6, maxIter = 200 } = {}) {
  const n = matrix.length;
  if (n === 0) return [];
  const outSum = matrix.map((row) => row.reduce((a, b) => a + b, 0));
  let scores = new Array(n).fill(1 / n);
  for (let it = 0; it < maxIter; it++) {
    const next = new Array(n).fill((1 - damping) / n);
    for (let j = 0; j < n; j++) {
      if (outSum[j] === 0) {
        // dangling node: spread its mass evenly
        for (let i = 0; i < n; i++) next[i] += (damping * scores[j]) / n;
        continue;
      }
      for (let i = 0; i < n; i++) {
        if (matrix[j][i] > 0) next[i] += (damping * scores[j] * matrix[j][i]) / outSum[j];
      }
    }
    const delta = next.reduce((d, v, i) => d + Math.abs(v - scores[i]), 0);
    scores = next;
    if (delta < tol) break;
  }
  return scores;
}

/** TextRank similarity: shared tokens / (log|Si| + log|Sj|). */
export function sentenceSimilarity(a, b) {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  let overlap = 0;
  for (const t of new Set(a)) if (setB.has(t)) overlap++;
  if (!overlap) return 0;
  const denom = Math.log(a.length + 1) + Math.log(b.length + 1);
  return overlap / denom;
}

/**
 * Rank all sentences of `text`. Returns [{index, sentence, score}] in document order.
 */
export function rankSentences(text, { minWords = 5 } = {}) {
  const sentences = splitSentences(text).filter((s) => words(s).length >= minWords);
  const tokens = sentences.map(contentTokens);
  const n = sentences.length;
  const matrix = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const w = sentenceSimilarity(tokens[i], tokens[j]);
      matrix[i][j] = w;
      matrix[j][i] = w;
    }
  }
  const scores = pageRank(matrix);
  // Sentences that open with an anaphoric pronoun ("That property...", "It...")
  // read badly out of context, so they are mildly down-weighted.
  const anaphoric = /^(this|that|these|those|it|they|such|he|she)\b/i;
  return sentences.map((sentence, index) => ({
    index,
    sentence,
    score: scores[index] * (anaphoric.test(sentence) ? 0.8 : 1),
  }));
}

/**
 * Extractive summary: the top-k sentences by TextRank score, returned in their
 * original order. Ties are broken by position (earlier wins) so output is stable.
 */
export function summarize(text, { sentences: k = 3 } = {}) {
  const ranked = rankSentences(text);
  const top = [...ranked]
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, k)
    .sort((a, b) => a.index - b.index);
  return top.map((r) => r.sentence);
}

/**
 * Keyphrases via TextRank on a co-occurrence word graph (window = 2 content
 * words), then adjacent top words are merged into multi-word phrases.
 */
export function extractKeyphrases(text, { top = 6 } = {}) {
  const sentences = splitSentences(text);
  const vocab = new Map(); // stem -> index
  const surface = new Map(); // stem -> most frequent surface form
  const surfaceCounts = new Map();
  const seqs = sentences.map((s) =>
    words(s).map((w) => {
      const lw = w.toLowerCase();
      if (lw.length <= 2 || STOPWORDS.has(lw) || PHRASE_STOP.has(lw) || /^\d+$/.test(lw)) return null;
      const st = stem(lw);
      if (!vocab.has(st)) vocab.set(st, vocab.size);
      const key = st + '\u0000' + lw;
      surfaceCounts.set(key, (surfaceCounts.get(key) || 0) + 1);
      return st;
    }),
  );
  for (const [key, c] of surfaceCounts) {
    const [st, lw] = key.split('\u0000');
    const prev = surface.get(st);
    if (!prev || c > prev.c) surface.set(st, { w: lw, c });
  }
  const n = vocab.size;
  if (n === 0) return [];
  const matrix = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const seq of seqs) {
    const content = seq.filter(Boolean);
    for (let i = 0; i + 1 < content.length; i++) {
      const a = vocab.get(content[i]);
      const b = vocab.get(content[i + 1]);
      if (a !== b) {
        matrix[a][b] += 1;
        matrix[b][a] += 1;
      }
    }
  }
  const scores = pageRank(matrix);
  const stems = [...vocab.keys()];
  const topCount = Math.max(top * 3, Math.ceil(n / 3));
  const topStems = new Set(
    stems.map((s, i) => [s, scores[i]]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, topCount).map((x) => x[0]),
  );
  // merge runs of adjacent top words (in the raw sequence, stopwords break runs)
  const phrases = new Map();
  for (const seq of seqs) {
    let run = [];
    const flush = () => {
      if (run.length) {
        const key = run.join(' ');
        const score = run.reduce((acc, st) => acc + scores[vocab.get(st)], 0) / Math.sqrt(run.length) * (run.length > 1 ? 1.15 : 1);
        const prev = phrases.get(key);
        phrases.set(key, { stems: run, score, count: (prev?.count || 0) + 1 });
      }
      run = [];
    };
    for (const st of seq) {
      if (st && topStems.has(st) && run.length < 3) run.push(st);
      else flush();
    }
    flush();
  }
  const result = [...phrases.values()]
    .map((p) => ({ phrase: p.stems.map((s) => surface.get(s).w).join(' '), score: p.score * Math.log(1 + p.count) }))
    .sort((a, b) => b.score - a.score || (a.phrase < b.phrase ? -1 : 1));
  // drop phrases fully contained in a higher-ranked one
  // diversity: skip a phrase that shares a word with one already picked
  const picked = [];
  const usedStems = new Set();
  for (const r of result) {
    const st = r.phrase.split(' ').map(stem);
    if (st.some((x) => usedStems.has(x))) continue;
    st.forEach((x) => usedStems.add(x));
    picked.push(r);
    if (picked.length >= top) break;
  }
  return picked.map((p) => p.phrase);
}

/**
 * Key points: each keyphrase paired with the highest-ranked sentence that
 * mentions it (and that is not already used), so every point is grounded.
 */
export function keyPoints(text, { top = 5 } = {}) {
  const ranked = rankSentences(text).sort((a, b) => b.score - a.score || a.index - b.index);
  const used = new Set();
  const points = [];
  for (const phrase of extractKeyphrases(text, { top: top + 3 })) {
    const stems = phrase.split(' ').map(stem);
    const hit = ranked.find((r) => !used.has(r.index) && stems.every((s) => contentTokens(r.sentence).includes(s)));
    if (!hit) continue;
    used.add(hit.index);
    points.push({ phrase, sentence: hit.sentence });
    if (points.length >= top) break;
  }
  return points;
}
