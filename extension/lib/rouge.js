// ROUGE-1 (unigram overlap), used by the evaluation script and tests.
function unigrams(text) {
  const counts = new Map();
  for (const w of String(text).toLowerCase().match(/[a-z0-9]+/g) || []) counts.set(w, (counts.get(w) || 0) + 1);
  return counts;
}

export function rouge1(candidate, reference) {
  const c = unigrams(candidate);
  const r = unigrams(reference);
  let overlap = 0;
  for (const [w, n] of c) overlap += Math.min(n, r.get(w) || 0);
  const cTotal = [...c.values()].reduce((a, b) => a + b, 0);
  const rTotal = [...r.values()].reduce((a, b) => a + b, 0);
  const precision = cTotal ? overlap / cTotal : 0;
  const recall = rTotal ? overlap / rTotal : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}
