# AI Reading Assistant – Chrome Extension (Manifest V3)

A Chrome extension that helps you read **the article you currently have open**. Click the icon and you get:

- a short **summary** (offline extractive TextRank by default, or an optional LLM)
- **key points**, each tied to a sentence from the article
- a **glossary** of hard terms, using the article's own definitions when it gives one
- **reading time** and **readability** (Flesch Reading Ease, Flesch-Kincaid grade)
- **highlight-to-explain**: select text on the page, click "Explain highlighted text"
- **Markdown export** of the summary, key points, glossary, explained highlights and your own notes

The extension only works on the page you are reading, and only after you click. It never fetches other pages, follows links or runs in the background on websites. It is not a scraper or crawler.

![Popup mockup](docs/popup-mockup.png)

> The image above is a **mockup drawn with Python/Pillow** from the extension's real offline output for a demo article. It is **not a browser screenshot**. Headless Chrome was not available, so the extension was not run inside a real browser for this portfolio build (see "What is tested / not tested").

## The client problem

A fictional client, *Quillmoor Learning* (an invented small e-learning company; not a real business), wants something for students and busy professionals who read long articles in the browser. They asked for:

1. A quick summary and the main points without copying text into a chatbot.
2. Hard terms explained in context.
3. A feel for how long and how difficult a text is before reading it.
4. Notes they can keep in Markdown (Obsidian, Notion and similar tools).
5. Privacy by default: nothing leaves the browser unless the user chooses an LLM and supplies their own API key.

## The solution

| Need | How it is solved |
|---|---|
| Summary without an API | `lib/summarize.js`: TextRank (PageRank over a sentence-similarity graph), deterministic, plain JS |
| Better summaries when wanted | `lib/providers/anthropic.js`: Anthropic Messages API, model `claude-sonnet-5-5`, **user's own key** saved in `chrome.storage.local` (never synced, never bundled) |
| Hard terms | `lib/glossary.js`: syllable and length heuristics, plus a boost for terms the author defines (appositives, "meaning …", "refers to …", "X is a …"). Definitions are **never invented** offline: either quoted from the article or marked "context only" |
| Reading time and difficulty | `lib/readability.js`: Flesch Reading Ease, Flesch-Kincaid grade, 238 words per minute |
| Highlight-to-explain | the popup reads `window.getSelection()` from the active tab, then shows the in-article definition, the source sentence and related sentences (offline) or a plain-language explanation (LLM) |
| Notes | `lib/markdown.js`: export a `.md` file or copy it to the clipboard; your notes are saved per page in `chrome.storage.local` |
| Robustness | `lib/pipeline.js`: if the LLM call fails (no key, HTTP error, refusal, invalid JSON), it falls back to the offline engine and shows a warning |

### Architecture

![Architecture](docs/architecture.png)

```
 user clicks icon
        │
 popup.html / popup.js ──executeScript(content.js)──▶ active tab: read <article>/<main> text + selection
        │                                              (activeTab + scripting; no fetch, no links followed)
        │ chrome.runtime.sendMessage
        ▼
 background.js (MV3 service worker, ES module)
        │  settings from chrome.storage.local
        ▼
 lib/pipeline.js ── clean.js → readability.js (always local)
        │
        ├── providers/offline.js   (default)  → summarize.js (TextRank) + glossary.js
        └── providers/anthropic.js (opt-in)   → POST https://api.anthropic.com/v1/messages
                                                  (only with the user's own key; falls back to offline on error)
```

**Permissions**: `activeTab`, `storage` and `scripting`, and nothing else. There are no `host_permissions` and no `content_scripts` that run on every page. The content script is injected into the current tab only when the user clicks. A test enforces this.

**Safety details**

- Page text is rendered with `textContent` only, never parsed as HTML.
- The CSP allows no inline scripts and no `eval`.
- The LLM prompt wraps page text in `<article>` tags and tells the model to treat it as data, not instructions (basic prompt-injection hygiene).
- The API key is sent only in the `x-api-key` header, never in the request body (tested with a mocked `fetch`).
- Calls go directly from the browser to the API, using the `anthropic-dangerous-direct-browser-access` header. This is acceptable here because each user supplies their own key; a multi-user product should route calls through its own backend instead.
- The official Anthropic SDK is not used because the extension has no build or bundler step. The provider calls the REST endpoint with `fetch`. It also sets server-side refusal `fallbacks: "default"` and structured JSON output (`output_config.format`).

## Project layout

```
extension/            ← load this folder in Chrome ("Load unpacked")
  manifest.json       MV3, permissions: activeTab, storage, scripting
  background.js       service worker (module): message router + settings
  content.js          injected on click; reads article text + selection
  popup.html/.js/.css UI: summary, key points, glossary, notes, explain, export
  options.html/.js    engine choice, API key (local only), model id, summary length
  icons/              16/32/48/128 PNG (generated by scripts/make_assets.py)
  lib/                plain ES modules (also imported by the Node tests)
data/articles.json    3 fictional articles + hand-written reference summaries + hand-labelled defined terms
demo/*.html           the same articles as web pages (with nav/cookie/footer noise) to try the extension on
scripts/evaluate.mjs  computes the metrics below and writes outputs/
scripts/build-demo.mjs regenerates demo/*.html from data/articles.json
scripts/make_assets.py icons, popup mockup, architecture diagram (Pillow)
tests/*.test.mjs      25 tests, Node's built-in runner, no dependencies
outputs/              sample analyses (JSON), exported notes (.md), metrics
docs/                 popup-mockup.png (MOCKUP), architecture.png
```

## Load it in Chrome (unpacked)

1. Open `chrome://extensions`, then switch on **Developer mode** (top right).
2. Click **Load unpacked** and select the `extension/` folder.
3. Serve the demo pages: `cd demo && python3 -m http.server 8000`, then open `http://localhost:8000/oskarra-salt-battery.html`. You can also open the files directly if you enable "Allow access to file URLs" for the extension.
4. Click the extension icon (or press Alt+Shift+R), then **Analyze this page**.
5. Optional: select a word such as *thermocline* on the page and click **Explain highlighted text**.
6. Optional LLM: open **Options**, choose "LLM (Anthropic API, your own key)", paste your key and save. Without a key, the extension stays offline.

## Run the tests

No `npm install` is needed. There are no dependencies, and the tests use Node's built-in runner (Node 20 or newer; developed on Node 22).

```bash
npm test                         # or: make test   or: node --test "tests/*.test.mjs"
node scripts/evaluate.mjs        # recompute metrics + outputs/
node scripts/build-demo.mjs      # rebuild demo/*.html
python3 scripts/make_assets.py   # rebuild icons + docs PNGs (needs Pillow)
```

Result in this build: **25 tests, 25 passing**.

## Measured results

Produced by `node scripts/evaluate.mjs` (see `outputs/metrics.md` and `outputs/metrics.json`). The data is three fictional articles of about 300 words each. I wrote a 3-sentence reference summary for each **before** running the summarizer. Hardware: Intel Xeon 2.10 GHz, Node v22.23.5, median of 50 runs per article.

| Article | Words | Flesch RE | FK grade | ROUGE-1 F1 TextRank | ROUGE-1 F1 Lead-3 baseline | Glossary recall* | Explain: definition found** | Median ms |
|---|---|---|---|---|---|---|---|---|
| oskarra-salt-battery | 332 | 50.4 | 11.1 | 0.397 | 0.397 | 5/5 | 5/5 | 12.9 |
| velloran-pollinator-roofs | 297 | 55.7 | 10.4 | 0.322 | 0.317 | 1/2 | 2/2 | 11.4 |
| dunmere-paper-fractions | 290 | 52.3 | 11.5 | 0.359 | 0.338 | 3/3 | 2/3 | 4.9 |
| **mean / total** | | | | **0.359** | **0.351** | **9/10** | **9/10** | **9.7** |

\* Glossary recall: hand-labelled terms that the article explicitly defines, counted as a hit if at least one word of the term appears in the 8-term glossary. This is a lenient measure.
\** Explain: whether highlighting that exact term finds an in-article definition.

**How to read these numbers**

- On these texts, the offline TextRank summary is **about as good as simply taking the first three sentences** (ROUGE-1 F1 0.359 vs 0.351). News-style texts put their main point first, so lead-3 is a strong baseline. The value of TextRank is that it also picks later sentences, such as the caveats.
- Three short articles are a smoke test, not a benchmark.
- Timings vary by about ±40% between runs on a shared machine. Expect roughly 5–15 ms per article on this hardware.
- The LLM provider was **not** evaluated. That would need a real API key and paid calls, which were not used in this build.

Sample outputs: `outputs/oskarra-salt-battery.analysis.json` and `outputs/oskarra-salt-battery.notes.md` (the exported Markdown), plus the same files for the other two articles.

## What is tested / not tested

**Tested automatically (Node, no browser):**

- Sentence splitting, syllable counting and the Flesch formulas (against hand-computed values).
- TextRank and PageRank properties: the summary is extractive, in document order and deterministic.
- Keyphrases, key points, glossary and in-text definition patterns, plus highlight explanation.
- Boilerplate cleaning, the 60k-character cap with its truncation warning, and Markdown export (escaping, filename).
- `content.js` extraction on a fake DOM: it skips nav/aside/footer and reads the selection.
- Anthropic provider with a **mocked `fetch`**: headers, model id, key placement, JSON parsing, refusal and HTTP-error fallback to offline.
- `manifest.json`: valid MV3, exactly the three permissions, no host permissions or global content scripts, all referenced files exist, icon PNG sizes match, no inline scripts.
- "Not a scraper" checks: no `fetch`/XHR/WebSocket in the content script, popup or service worker, and the only network call in the extension is the opt-in LLM provider.
- No API key is committed anywhere.
- The demo HTML pages contain exactly the evaluated articles.

**Not tested:**

- Inside a real Chrome browser. Headless Chrome was not available in the build environment, so the popup, `chrome.scripting` injection, the service-worker messaging and the download and clipboard actions were reviewed but not run. The PNG in `docs/` is a mockup, not a screenshot.
- The live Anthropic API. It is never called without a user key, and no key was used here. The model id `claude-sonnet-5-5` and request shape follow the API docs but were not exercised against the real service.
- Non-English pages. The syllable counter and stop words are English-only, so Flesch scores on other languages are not meaningful.
- Real-world websites with unusual layouts (paywalls, infinite scroll, heavy JavaScript rendering). The extractor uses `<article>`/`<main>` heuristics.
- Chrome Web Store packaging or review. Nothing was published.

## Limitations and next steps

- Glossary ranking is heuristic. It can list long but common words ("maintenance", "desirable") when the article defines few terms.
- Offline key points are anchored on keyphrases, so they are less fluent than LLM bullets.
- Possible next steps: an on-device model, multi-language syllable rules, and highlighting summary sentences in the page.

All articles, places, organisations and the client in this project are fictional.
