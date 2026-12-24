// Default provider: fully offline, deterministic, no network.
import { summarize, keyPoints } from '../summarize.js';
import { buildGlossary, explainSelection } from '../glossary.js';

export class OfflineProvider {
  constructor({ summarySentences = 3 } = {}) {
    this.id = 'offline-textrank';
    this.summarySentences = summarySentences;
  }

  async analyze({ text }) {
    return {
      summary: summarize(text, { sentences: this.summarySentences }),
      keyPoints: keyPoints(text, { top: 5 }),
      glossary: buildGlossary(text, { top: 8 }),
    };
  }

  async explain({ selection, text }) {
    const r = explainSelection(selection, text);
    return { ...r, explanation: null };
  }
}
