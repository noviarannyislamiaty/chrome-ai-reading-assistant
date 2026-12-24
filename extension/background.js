// MV3 service worker (ES module). Owns settings and runs the analysis so the
// popup stays thin. It never fetches web pages: the only text it sees is what
// the popup extracted from the tab the user is reading, after the user clicked.
import { analyzeDocument, explainInDocument } from './lib/pipeline.js';
import { DEFAULT_SETTINGS } from './lib/providers/index.js';

async function getSettings() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...stored };
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const missing = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).filter(([k]) => !(k in current)));
  if (Object.keys(missing).length) await chrome.storage.local.set(missing);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // only accept messages from this extension's own pages
  if (sender.id !== chrome.runtime.id) return false;
  (async () => {
    const settings = await getSettings();
    if (msg?.type === 'analyze') return analyzeDocument(msg.extraction, settings);
    if (msg?.type === 'explain') return explainInDocument(msg.extraction, settings);
    if (msg?.type === 'get-settings') {
      const { apiKey, ...rest } = settings;
      return { ...rest, hasKey: Boolean(apiKey) };
    }
    throw new Error(`Unknown message type: ${msg?.type}`);
  })()
    .then((data) => sendResponse({ ok: true, data }))
    .catch((e) => sendResponse({ ok: false, error: e.message }));
  return true; // async response
});
