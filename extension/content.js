// Content script, injected ONLY into the active tab and ONLY when the user
// clicks "Analyze" in the popup (activeTab + scripting). It reads the visible
// article text of the current page and the user's selection. It performs no
// network requests and follows no links: this is not a scraper or crawler.
(() => {
  const BLOCK_SELECTOR = 'h1, h2, h3, p, li, blockquote';
  const EXCLUDE_SELECTOR = 'nav, footer, aside, form, script, style, noscript, [aria-hidden="true"], [role="navigation"]';

  function pickRoot(doc) {
    const candidates = [...doc.querySelectorAll('article, main, [role="main"]')];
    if (!candidates.length) return doc.body;
    // the candidate with the most paragraph text wins
    let best = candidates[0];
    let bestLen = -1;
    for (const c of candidates) {
      const len = [...c.querySelectorAll('p')].reduce((n, p) => n + (p.textContent || '').length, 0);
      if (len > bestLen) {
        best = c;
        bestLen = len;
      }
    }
    return best;
  }

  function extractArticle(doc = document, win = window) {
    const root = pickRoot(doc);
    const blocks = [];
    for (const el of root ? root.querySelectorAll(BLOCK_SELECTOR) : []) {
      if (el.closest && el.closest(EXCLUDE_SELECTOR)) continue;
      // avoid double-counting a <p> inside an <li>/<blockquote>
      if (el.tagName !== 'P' && el.querySelector && el.querySelector('p')) continue;
      const text = (el.innerText || el.textContent || '').trim();
      if (text) blocks.push({ type: el.tagName.toLowerCase(), text });
    }
    const selection = win.getSelection ? String(win.getSelection() || '').trim() : '';
    return {
      title: doc.title || '',
      url: (win.location && win.location.href) || '',
      lang: (doc.documentElement && doc.documentElement.lang) || '',
      blocks,
      selection: selection.slice(0, 2000),
    };
  }

  globalThis.__readingAssistant = { extractArticle };
})();
