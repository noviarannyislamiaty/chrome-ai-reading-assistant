// Builds demo/*.html from data/articles.json: realistic-looking article pages
// (with nav, cookie banner and footer noise) to open in Chrome and try the
// extension on. All content is fictional.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { articles } = JSON.parse(fs.readFileSync(path.join(root, 'data/articles.json'), 'utf8'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const links = articles.map((a) => `<li><a href="${a.id}.html">${esc(a.title)}</a></li>`).join('\n      ');
for (const a of articles) {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(a.title)} | Demo Gazette (fictional demo site)</title>
  <style>
    body { font: 18px/1.6 Georgia, serif; max-width: 720px; margin: 0 auto; padding: 24px; color: #222; background: #fffdf8; }
    nav, footer, .cookie { font: 14px system-ui, sans-serif; color: #555; }
    nav ul { list-style: none; padding: 0; display: flex; gap: 16px; }
    .cookie { background: #f1eee6; padding: 10px; border-radius: 6px; }
    .byline { color: #777; font-style: italic; }
  </style>
</head>
<body>
  <nav aria-label="Site">
    <ul>
      <li><a href="index.html">Home</a></li>
      ${links}
    </ul>
  </nav>
  <div class="cookie"><p>We use cookies to remember your reading preferences on this demo page.</p></div>
  <main>
    <article>
      <h1>${esc(a.title)}</h1>
      <p class="byline">${esc(a.byline)}</p>
${a.paragraphs.map((p) => `      <p>${esc(p)}</p>`).join('\n')}
    </article>
    <aside><p>Related: more fictional stories from the same imaginary newsroom are linked above.</p></aside>
  </main>
  <footer><p>Demo Gazette is a fictional publication created for a software demo. All rights reserved.</p></footer>
</body>
</html>
`;
  fs.writeFileSync(path.join(root, 'demo', `${a.id}.html`), html);
}
fs.writeFileSync(
  path.join(root, 'demo', 'index.html'),
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>Demo articles (fictional)</title></head>
<body style="font:16px system-ui;max-width:640px;margin:40px auto">
  <h1>Demo articles</h1>
  <p>Fictional articles for trying the AI Reading Assistant extension. Open one, then click the extension icon.</p>
  <ul>
    ${links}
  </ul>
</body></html>
`,
);
console.log(`wrote ${articles.length + 1} demo pages`);
