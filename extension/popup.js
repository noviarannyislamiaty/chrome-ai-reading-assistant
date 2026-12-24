import { toMarkdown, markdownFilename } from './lib/markdown.js';

const $ = (id) => document.getElementById(id);
let analysis = null;
const highlights = [];

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text; // textContent only: page text is never parsed as HTML
  if (cls) e.className = cls;
  return e;
}

function setStatus(msg) {
  $('status').textContent = msg || '';
}

function send(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (res) => {
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      if (!res?.ok) return reject(new Error(res?.error || 'Unknown error'));
      resolve(res.data);
    });
  });
}

/** Inject the content script into the active tab (user gesture + activeTab) and read the article. */
async function extractFromActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:|^file:/.test(tab.url || 'https:')) throw new Error('This page cannot be read (browser pages are off-limits).');
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => globalThis.__readingAssistant.extractArticle(),
  });
  return result;
}

function render(a) {
  $('result').hidden = false;
  $('engine').textContent = a.provider.startsWith('anthropic') ? 'LLM' : 'offline';
  $('title').textContent = a.meta.title;
  const stats = $('stats');
  stats.replaceChildren(
    el('span', `${a.stats.readingTimeMin} min read`, 'stat'),
    el('span', `${a.stats.words} words`, 'stat'),
    el('span', `Flesch ${a.stats.fleschReadingEase} · ${a.stats.level}`, 'stat'),
    el('span', `Grade ${a.stats.fleschKincaidGrade}`, 'stat'),
  );
  $('tab-summary').replaceChildren(el('p', a.summary.join(' ')));
  const ul = el('ul');
  for (const k of a.keyPoints) {
    const li = el('li');
    li.append(el('strong', k.phrase + ': '), document.createTextNode(k.sentence));
    ul.append(li);
  }
  $('tab-points').replaceChildren(ul);
  const dl = el('dl');
  for (const g of a.glossary) {
    dl.append(el('dt', g.term), el('dd', g.definition || `Used in: "${g.context}"`));
  }
  $('tab-glossary').replaceChildren(dl);
  $('warnings').replaceChildren(...(a.warnings || []).map((w) => el('li', w)));
}

$('analyze').addEventListener('click', async () => {
  setStatus('Reading this page…');
  try {
    const extraction = await extractFromActiveTab();
    const a = await send({ type: 'analyze', extraction });
    if (a.empty) {
      setStatus(a.warnings[0]);
      return;
    }
    analysis = a;
    render(a);
    const key = 'notes:' + a.meta.url;
    const saved = await chrome.storage.local.get(key);
    $('notes').value = saved[key] || '';
    setStatus(`Done in ${a.timingMs} ms.`);
  } catch (e) {
    setStatus(e.message);
  }
});

$('explain').addEventListener('click', async () => {
  try {
    const extraction = await extractFromActiveTab();
    const r = await send({ type: 'explain', extraction });
    const box = $('explanation');
    if (r.error) return box.replaceChildren(el('p', r.error));
    const parts = [el('blockquote', r.selection)];
    if (r.explanation) parts.push(el('p', r.explanation));
    if (r.definition) parts.push(el('p', 'Definition in the article: ' + r.definition));
    if (!r.explanation && r.inSentence) parts.push(el('p', 'Context: ' + r.inSentence));
    if (r.readability) parts.push(el('p', `This passage: Flesch ${r.readability.fleschReadingEase} (${r.readability.level}).`, 'muted'));
    parts.push(el('p', r.warning || r.note, 'muted'));
    box.replaceChildren(...parts);
    highlights.push(r);
  } catch (e) {
    setStatus(e.message);
  }
});

$('notes').addEventListener('input', () => {
  if (analysis) chrome.storage.local.set({ ['notes:' + analysis.meta.url]: $('notes').value });
});

function markdown() {
  return toMarkdown(analysis, { notes: $('notes').value, highlights });
}

$('export').addEventListener('click', () => {
  if (!analysis) return;
  const url = URL.createObjectURL(new Blob([markdown()], { type: 'text/markdown' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: markdownFilename(analysis.meta.title) });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
});

$('copy').addEventListener('click', async () => {
  if (!analysis) return;
  await navigator.clipboard.writeText(markdown());
  setStatus('Markdown copied.');
});

document.querySelectorAll('.tabs button').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('.tab').forEach((t) => (t.hidden = t.id !== 'tab-' + b.dataset.tab));
  }),
);

$('options').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

send({ type: 'get-settings' })
  .then((s) => ($('engine').textContent = s.provider === 'anthropic' && s.hasKey ? 'LLM' : 'offline'))
  .catch(() => {});
