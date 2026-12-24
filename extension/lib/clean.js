// Turns the raw blocks that content.js reads from the CURRENT page into clean
// article text. No network access here or anywhere in the content path.
import { normalizeWhitespace, words } from './text.js';

export const MAX_CHARS = 60000; // hard cap so a huge page cannot stall the popup

const BOILERPLATE = [
  /^(accept|reject|manage) (all )?cookies?/i,
  /we use cookies/i,
  /^(subscribe|sign up) (to|for) (our|the) newsletter/i,
  /^share (this|on)\b/i,
  /^(advertisement|sponsored)$/i,
  /^(read more|continue reading|related articles?)$/i,
  /^all rights reserved/i,
  /^©|^copyright \d{4}/i,
];

export function isBoilerplate(text) {
  return BOILERPLATE.some((re) => re.test(text.trim()));
}

/**
 * blocks: [{type: 'h1'|'h2'|'h3'|'p'|'li'|'blockquote', text}]
 * Returns {title, text, paragraphs, headings, truncated}.
 */
export function cleanBlocks(blocks, { title = '' } = {}) {
  const seen = new Set();
  const paragraphs = [];
  const headings = [];
  let total = 0;
  let truncated = false;
  for (const b of blocks || []) {
    const t = normalizeWhitespace(b?.text).replace(/\n+/g, ' ');
    if (!t || isBoilerplate(t)) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (/^h[1-6]$/.test(b.type)) {
      headings.push(t);
      continue;
    }
    // short fragments (bylines, captions, buttons) are not article prose
    if (b.type === 'p' && words(t).length < 6) continue;
    if (b.type === 'li' && words(t).length < 4) continue;
    if (total + t.length > MAX_CHARS) {
      truncated = true;
      break;
    }
    total += t.length + 1;
    paragraphs.push(/[.!?"')]$/.test(t) ? t : t + '.');
  }
  return {
    title: normalizeWhitespace(title) || headings[0] || 'Untitled page',
    text: paragraphs.join('\n'),
    paragraphs,
    headings,
    truncated,
  };
}
