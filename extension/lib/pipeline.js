// The one entry point the service worker calls. Readability and reading time
// are always computed locally; summary/key points/glossary come from the
// selected provider, with automatic fallback to the offline provider.
import { cleanBlocks } from './clean.js';
import { readabilityReport } from './readability.js';
import { createProvider, DEFAULT_SETTINGS } from './providers/index.js';
import { OfflineProvider } from './providers/offline.js';

const now = () => (globalThis.performance?.now ? performance.now() : Date.now());

export function prepareDocument(extraction) {
  const doc = cleanBlocks(extraction.blocks, { title: extraction.title });
  return { ...doc, url: extraction.url || '', selection: extraction.selection || '' };
}

export async function analyzeDocument(extraction, settings = {}, { fetchImpl } = {}) {
  const t0 = now();
  const doc = prepareDocument(extraction);
  const warnings = [];
  if (doc.truncated) warnings.push('Very long page: only the first part of the text was analysed.');
  if (!doc.text) {
    return { meta: { title: doc.title, url: doc.url }, empty: true, warnings: ['No readable article text found on this page.'] };
  }
  const s = { ...DEFAULT_SETTINGS, ...settings };
  if (s.provider === 'anthropic' && !s.apiKey) warnings.push('LLM provider selected but no API key saved; used the offline summarizer.');
  let provider = createProvider(s, { fetchImpl });
  let result;
  try {
    result = await provider.analyze(doc);
  } catch (e) {
    warnings.push(`${e.message} Fell back to the offline summarizer.`);
    provider = new OfflineProvider({ summarySentences: s.summarySentences });
    result = await provider.analyze(doc);
  }
  return {
    meta: { title: doc.title, url: doc.url, headings: doc.headings },
    stats: readabilityReport(doc.text),
    ...result,
    provider: provider.id,
    warnings,
    timingMs: Math.round((now() - t0) * 10) / 10,
  };
}

export async function explainInDocument(extraction, settings = {}, { fetchImpl } = {}) {
  const doc = prepareDocument(extraction);
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const provider = createProvider(s, { fetchImpl });
  try {
    return { ...(await provider.explain({ selection: doc.selection, title: doc.title, text: doc.text })), provider: provider.id };
  } catch (e) {
    const off = new OfflineProvider();
    return { ...(await off.explain({ selection: doc.selection, text: doc.text })), provider: off.id, warning: `${e.message} Used the offline explainer.` };
  }
}
