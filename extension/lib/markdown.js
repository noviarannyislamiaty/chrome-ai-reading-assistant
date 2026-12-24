// Markdown export of the reader's notes.

function esc(s) {
  return String(s ?? '').replace(/([\\`*_[\]<>])/g, '\\$1');
}

export function toMarkdown(analysis, { notes = '', highlights = [], date = new Date() } = {}) {
  const a = analysis;
  const s = a.stats;
  const lines = [];
  lines.push(`# Notes: ${esc(a.meta.title)}`, '');
  if (a.meta.url) lines.push(`- Source: <${a.meta.url}>`);
  lines.push(`- Saved: ${date.toISOString().slice(0, 10)}`);
  lines.push(`- Summary engine: ${a.provider}`);
  lines.push(
    `- Reading time: ~${s.readingTimeMin} min (${s.words} words) · Flesch Reading Ease ${s.fleschReadingEase} (${s.level}) · Grade ${s.fleschKincaidGrade}`,
    '',
  );
  lines.push('## Summary', '', esc(a.summary.join(' ')), '');
  if (a.keyPoints?.length) {
    lines.push('## Key points', '');
    for (const k of a.keyPoints) lines.push(`- **${esc(k.phrase)}**: ${esc(k.sentence)}`);
    lines.push('');
  }
  if (a.glossary?.length) {
    lines.push('## Glossary', '');
    for (const g of a.glossary) {
      const def = g.definition ? esc(g.definition) : `_(no definition in text)_ used in: "${esc(g.context)}"`;
      lines.push(`- **${esc(g.term)}**: ${def}`);
    }
    lines.push('');
  }
  if (highlights.length) {
    lines.push('## Highlights explained', '');
    for (const h of highlights) {
      lines.push(`> ${esc(h.selection)}`, '');
      if (h.explanation) lines.push(esc(h.explanation), '');
      else if (h.definition) lines.push(`Definition (from article): ${esc(h.definition)}`, '');
    }
  }
  if (notes && notes.trim()) lines.push('## My notes', '', notes.trim(), '');
  if (a.warnings?.length) lines.push('---', ...a.warnings.map((w) => `_Note: ${esc(w)}_`), '');
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

/** Safe filename from a title, e.g. "notes-how-salt-stores-sun.md". */
export function markdownFilename(title) {
  const slug = String(title || 'page')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'page';
  return `notes-${slug}.md`;
}
