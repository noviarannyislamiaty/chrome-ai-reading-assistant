import { DEFAULT_SETTINGS } from './lib/providers/index.js';

const $ = (id) => document.getElementById(id);

async function load() {
  const s = { ...DEFAULT_SETTINGS, ...(await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS))) };
  $('provider').value = s.provider;
  $('apiKey').value = s.apiKey ? '••••••••' : '';
  $('model').value = s.model;
  $('summarySentences').value = s.summarySentences;
}

$('save').addEventListener('click', async () => {
  const update = {
    provider: $('provider').value,
    model: $('model').value.trim() || DEFAULT_SETTINGS.model,
    summarySentences: Math.min(8, Math.max(1, parseInt($('summarySentences').value, 10) || 3)),
  };
  const key = $('apiKey').value.trim();
  if (key && !/^•+$/.test(key)) update.apiKey = key;
  await chrome.storage.local.set(update);
  $('status').textContent = 'Saved.';
  load();
});

$('clearKey').addEventListener('click', async () => {
  await chrome.storage.local.set({ apiKey: '', provider: 'offline' });
  $('status').textContent = 'Key removed; switched to offline engine.';
  load();
});

load();
