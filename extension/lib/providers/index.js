import { OfflineProvider } from './offline.js';
import { AnthropicProvider, DEFAULT_MODEL } from './anthropic.js';

export const DEFAULT_SETTINGS = Object.freeze({
  provider: 'offline', // 'offline' | 'anthropic'
  apiKey: '',
  model: DEFAULT_MODEL,
  summarySentences: 3,
});

/** Pick a provider from saved settings. Falls back to offline if no key. */
export function createProvider(settings = {}, { fetchImpl } = {}) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  if (s.provider === 'anthropic' && s.apiKey) {
    return new AnthropicProvider({ apiKey: s.apiKey, model: s.model || DEFAULT_MODEL, summarySentences: s.summarySentences, fetchImpl });
  }
  return new OfflineProvider({ summarySentences: s.summarySentences });
}
