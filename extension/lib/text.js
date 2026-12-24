// Text utilities shared by every feature. Pure functions, no browser APIs,
// so the same module runs in the extension and under `node --test`.

const ABBREVIATIONS = new Set([
  'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'vs', 'etc', 'e.g', 'i.e',
  'fig', 'no', 'approx', 'dept', 'est', 'inc', 'ltd', 'co', 'mt', 'jan', 'feb',
  'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
]);

export const STOPWORDS = new Set((
  'a about above after again against all also am an and any are as at be because been before being below ' +
  'between both but by can could did do does doing down during each either few for from further had has have ' +
  'having he her here hers herself him himself his how however i if in into is it its itself just let like ' +
  'made make many may me might more most much must my myself no nor not now of off on once one only or other ' +
  'our ours ourselves out over own per same she should so some such than that the their theirs them themselves ' +
  'then there these they this those through to too two under until up upon us very was we were what when where ' +
  'which while who whom why will with within without would yet you your yours yourself yourselves said says ' +
  'still even every across around among another since though whether rather instead each almost already ' +
  'often new first last year years three four five several used using use get got way ways'
).split(/\s+/));

/** Collapse whitespace and normalise quotes/dashes. */
export function normalizeWhitespace(text) {
  return String(text ?? '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/ /g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/**
 * Split text into sentences. Handles common abbreviations, decimals ("3.5")
 * and initials, and treats newlines as hard paragraph boundaries.
 */
export function splitSentences(text) {
  const out = [];
  for (const para of normalizeWhitespace(text).split(/\n+/)) {
    let start = 0;
    const re = /[.!?]+["')\]]*(?=\s+|$)/g;
    let m;
    while ((m = re.exec(para)) !== null) {
      const end = m.index + m[0].length;
      const before = para.slice(start, m.index);
      const lastWord = (before.match(/([A-Za-z.]+)$/) || [''])[0].toLowerCase();
      const rest = para.slice(end).trimStart();
      const isAbbrev = m[0] === '.' && (ABBREVIATIONS.has(lastWord.replace(/\.$/, '')) || /^[a-z]$/i.test(lastWord));
      const nextStartsLower = rest.length > 0 && /^[a-z]/.test(rest);
      if (isAbbrev || nextStartsLower) continue;
      const s = para.slice(start, end).trim();
      if (s) out.push(s);
      start = end;
    }
    const tail = para.slice(start).trim();
    if (tail) out.push(tail);
  }
  return out;
}

/** Word tokens (letters, digits, inner apostrophes/hyphens). */
export function words(text) {
  return String(text ?? '').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || [];
}

/** Very light suffix stripper so "gardens"/"garden" match. Deterministic. */
export function stem(word) {
  let w = word.toLowerCase();
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('es') && /(s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** Lower-cased, stop-word-free, stemmed content tokens. */
export function contentTokens(text) {
  return words(text)
    .map((w) => w.toLowerCase())
    .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w))
    .map(stem);
}

/** Heuristic English syllable counter (vowel groups, silent-e rules). */
export function countSyllables(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, '');
  w = w.replace(/^y/, '');
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}
