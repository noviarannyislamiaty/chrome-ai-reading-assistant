import { splitSentences, words, countSyllables } from './text.js';

export const WORDS_PER_MINUTE = 238; // commonly cited adult silent-reading average for non-fiction

/** Basic counts used by the readability formulas. */
export function textStats(text) {
  const sentences = splitSentences(text);
  const ws = words(text).filter((w) => /[A-Za-z]/.test(w));
  const syllables = ws.reduce((n, w) => n + countSyllables(w), 0);
  const complexWords = ws.filter((w) => countSyllables(w) >= 3).length;
  return {
    sentences: sentences.length,
    words: ws.length,
    syllables,
    complexWords,
    characters: ws.reduce((n, w) => n + w.length, 0),
  };
}

/** Flesch Reading Ease: 206.835 - 1.015 (words/sentence) - 84.6 (syllables/word). */
export function fleschReadingEase(stats) {
  if (!stats.words || !stats.sentences) return null;
  return 206.835 - 1.015 * (stats.words / stats.sentences) - 84.6 * (stats.syllables / stats.words);
}

/** Flesch-Kincaid Grade Level: 0.39 (w/s) + 11.8 (syl/w) - 15.59. */
export function fleschKincaidGrade(stats) {
  if (!stats.words || !stats.sentences) return null;
  return 0.39 * (stats.words / stats.sentences) + 11.8 * (stats.syllables / stats.words) - 15.59;
}

/** Human label for a Flesch Reading Ease score (standard Flesch bands). */
export function easeLabel(score) {
  if (score == null) return 'n/a';
  if (score >= 90) return 'Very easy';
  if (score >= 80) return 'Easy';
  if (score >= 70) return 'Fairly easy';
  if (score >= 60) return 'Standard';
  if (score >= 50) return 'Fairly difficult';
  if (score >= 30) return 'Difficult';
  return 'Very difficult';
}

/** Reading time in whole minutes (minimum 1 for any non-empty text). */
export function readingTimeMinutes(wordCount, wpm = WORDS_PER_MINUTE) {
  if (!wordCount) return 0;
  return Math.max(1, Math.round(wordCount / wpm));
}

/** Everything the popup's "Stats" panel shows. */
export function readabilityReport(text) {
  const stats = textStats(text);
  const ease = fleschReadingEase(stats);
  const grade = fleschKincaidGrade(stats);
  const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
  return {
    ...stats,
    readingTimeMin: readingTimeMinutes(stats.words),
    fleschReadingEase: round1(ease),
    fleschKincaidGrade: round1(grade),
    level: easeLabel(ease),
  };
}
