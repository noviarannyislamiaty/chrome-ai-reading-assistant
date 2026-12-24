"""Generate extension icons, a popup MOCKUP and an architecture diagram with Pillow.

The mockup is drawn from the real analysis JSON written by `node scripts/evaluate.mjs`
(outputs/oskarra-salt-battery.analysis.json). It is a drawing, not a browser screenshot.
Run: python3 scripts/make_assets.py
"""
import json
import os
import textwrap

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_DIR = "/usr/share/fonts/truetype/dejavu"
GREEN = (47, 111, 94)
INK = (31, 41, 51)
MUTED = (100, 116, 139)
BG = (251, 250, 247)
LINE = (229, 225, 216)


def font(size, bold=False, serif=False):
    name = ("DejaVuSerif" if serif else "DejaVuSans") + ("-Bold" if bold else "") + ".ttf"
    try:
        return ImageFont.truetype(os.path.join(FONT_DIR, name), size)
    except OSError:
        return ImageFont.load_default()


# ---------------------------------------------------------------- icons
def make_icon(size):
    s = 8  # supersample for smooth edges
    big = size * s
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, big - 1, big - 1], radius=big // 5, fill=GREEN)
    # open book: two pages
    m = big * 0.18
    top, bottom, mid = big * 0.30, big * 0.78, big / 2
    d.polygon([(m, top), (mid - big * 0.02, top + big * 0.06), (mid - big * 0.02, bottom), (m, bottom - big * 0.06)], fill=(255, 255, 255))
    d.polygon([(big - m, top), (mid + big * 0.02, top + big * 0.06), (mid + big * 0.02, bottom), (big - m, bottom - big * 0.06)], fill=(236, 244, 240))
    if size >= 32:  # text lines only where they are visible
        for i in range(3):
            y = top + big * (0.14 + i * 0.12)
            d.line([(m + big * 0.06, y), (mid - big * 0.08, y + big * 0.03)], fill=(170, 200, 188), width=max(1, big // 60))
    # spark (the "AI" hint)
    cx, cy, r = big * 0.76, big * 0.22, big * 0.12
    d.polygon([(cx, cy - r), (cx + r * 0.3, cy - r * 0.3), (cx + r, cy), (cx + r * 0.3, cy + r * 0.3), (cx, cy + r), (cx - r * 0.3, cy + r * 0.3), (cx - r, cy), (cx - r * 0.3, cy - r * 0.3)], fill=(250, 204, 21))
    return img.resize((size, size), Image.LANCZOS)


def wrap(draw, text, fnt, width_px):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if draw.textlength(trial, font=fnt) <= width_px:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_text_block(d, xy, text, fnt, width, fill=INK, spacing=6, max_lines=None):
    x, y = xy
    lines = wrap(d, text, fnt, width)
    if max_lines and len(lines) > max_lines:
        lines = lines[:max_lines]
        lines[-1] = lines[-1].rstrip(".,;") + " …"
    for ln in lines:
        d.text((x, y), ln, font=fnt, fill=fill)
        y += fnt.size + spacing
    return y


# ---------------------------------------------------------------- mockup
def popup_panel(a, tab, w=560, h=900):
    img = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(img)
    pad = 22
    icon = make_icon(32)
    img.paste(icon, (pad, 18), icon)
    d.text((pad + 44, 20), "Reading Assistant", font=font(22, True), fill=INK)
    badge = "offline"
    bw = d.textlength(badge, font=font(15)) + 20
    d.rounded_rectangle([w - pad - bw, 22, w - pad, 48], radius=12, fill=(230, 239, 233))
    d.text((w - pad - bw + 10, 25), badge, font=font(15), fill=GREEN)
    y = 70
    y = draw_text_block(d, (pad, y), a["meta"]["title"], font(19, True), w - 2 * pad, max_lines=2) + 8
    st = a["stats"]
    chips = [f"{st['readingTimeMin']} min read", f"{st['words']} words", f"Flesch {st['fleschReadingEase']} · {st['level']}", f"Grade {st['fleschKincaidGrade']}"]
    x = pad
    for c in chips:
        cw = d.textlength(c, font=font(15)) + 18
        if x + cw > w - pad:
            x, y = pad, y + 36
        d.rounded_rectangle([x, y, x + cw, y + 28], radius=7, fill=(255, 255, 255), outline=LINE)
        d.text((x + 9, y + 5), c, font=font(15), fill=INK)
        x += cw + 8
    y += 44
    tabs = ["Summary", "Key points", "Glossary", "Notes"]
    x = pad
    for t in tabs:
        tw = d.textlength(t, font=font(16, t == tab))
        d.text((x, y), t, font=font(16, t == tab), fill=GREEN if t == tab else MUTED)
        if t == tab:
            d.line([(x, y + 26), (x + tw, y + 26)], fill=GREEN, width=3)
        x += tw + 22
    d.line([(pad, y + 28), (w - pad, y + 28)], fill=LINE, width=1)
    y += 42
    body = font(15)
    if tab == "Summary":
        y = draw_text_block(d, (pad, y), " ".join(a["summary"]), body, w - 2 * pad, spacing=7) + 10
        d.text((pad, y), "Key points", font=font(16, True), fill=INK)
        y += 28
        for k in a["keyPoints"][:3]:
            d.ellipse([pad + 2, y + 7, pad + 8, y + 13], fill=GREEN)
            y = draw_text_block(d, (pad + 16, y), f"{k['phrase']}: {k['sentence']}", body, w - 2 * pad - 36, max_lines=2, spacing=6) + 6
    else:
        for g in a["glossary"][:5]:
            d.text((pad, y), g["term"], font=font(16, True), fill=INK)
            y += 24
            txt = g["definition"] or f'Used in: "{g["context"]}"'
            y = draw_text_block(d, (pad, y), txt, body, w - 2 * pad, fill=(51, 65, 85), max_lines=2) + 8
        ex = a["sampleExplain"]
        y += 4
        d.rounded_rectangle([pad, y, w - pad, y + 34], radius=7, fill=(255, 255, 255), outline=LINE)
        d.text((pad + 12, y + 8), "Explain highlighted text", font=font(15), fill=INK)
        y += 46
        d.line([(pad + 2, y), (pad + 2, y + 22)], fill=GREEN, width=3)
        d.text((pad + 12, y), ex["selection"], font=font(15, True), fill=INK)
        y += 28
        y = draw_text_block(d, (pad, y), "Definition in the article: " + (ex.get("definition") or "—"), body, w - 2 * pad, max_lines=3) + 4
        y = draw_text_block(d, (pad, y), ex["note"], font(13), w - 2 * pad, fill=MUTED, max_lines=2)
    # action buttons at bottom
    by = h - 64
    d.rounded_rectangle([pad, by, pad + 130, by + 38], radius=7, fill=GREEN)
    d.text((pad + 18, by + 9), "Export .md", font=font(16, True), fill=(255, 255, 255))
    d.rounded_rectangle([pad + 144, by, pad + 314, by + 38], radius=7, fill=(255, 255, 255), outline=LINE)
    d.text((pad + 160, by + 9), "Copy Markdown", font=font(16), fill=INK)
    d.rectangle([0, 0, w - 1, h - 1], outline=(200, 196, 188), width=2)
    return img


def make_mockup(a, path, article_paras):
    W, H = 1900, 1080
    img = Image.new("RGB", (W, H), (233, 236, 240))
    d = ImageDraw.Draw(img)
    # browser chrome
    d.rounded_rectangle([30, 70, W - 30, H - 30], radius=14, fill=(255, 255, 255), outline=(200, 204, 210))
    d.rectangle([31, 71, W - 31, 125], fill=(222, 226, 231))
    for i, c in enumerate([(239, 68, 68), (245, 158, 11), (34, 197, 94)]):
        d.ellipse([52 + i * 24, 90, 66 + i * 24, 104], fill=c)
    d.rounded_rectangle([150, 84, 1480, 112], radius=14, fill=(255, 255, 255))
    d.text((168, 89), "demo/oskarra-salt-battery.html  (local fictional demo page)", font=font(15), fill=MUTED)
    ic = make_icon(32)
    img.paste(ic, (1510, 82), ic)
    # page content
    x0, y = 70, 160
    y = draw_text_block(d, (x0, y), a["meta"]["title"], font(28, True, serif=True), 560) + 14
    for p in article_paras[:6]:
        if y > H - 120:
            break
        y = draw_text_block(d, (x0, y), p, font(16, serif=True), 560, fill=(55, 55, 55), spacing=7) + 12
    # highlighted word
    # popups
    p1 = popup_panel(a, "Summary", 520, 860)
    p2 = popup_panel(a, "Glossary", 520, 860)
    shadow = Image.new("RGB", (520, 860), (190, 194, 200))
    for x in (690, 1250):
        img.paste(shadow, (x + 10, 158))
    img.paste(p1, (690, 148))
    img.paste(p2, (1250, 148))
    d.text((700, 1020), "Popup – Summary tab", font=font(14), fill=MUTED)
    d.text((1260, 1020), "Popup – Glossary tab + Explain highlighted text", font=font(14), fill=MUTED)
    # label
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 54], fill=(31, 41, 51))
    d.text((24, 14), "MOCKUP – drawn with Python/Pillow from the extension's real offline output; not a browser screenshot", font=font(19, True), fill=(250, 204, 21))
    img.save(path, optimize=True)


# ---------------------------------------------------------------- architecture
def box(d, xy, title, lines, fill):
    x0, y0, x1, y1 = xy
    d.rounded_rectangle(xy, radius=12, fill=fill, outline=(120, 130, 140), width=2)
    d.text((x0 + 14, y0 + 10), title, font=font(18, True), fill=INK)
    y = y0 + 40
    for ln in lines:
        d.text((x0 + 14, y), ln, font=font(14), fill=(51, 65, 85))
        y += 21


def arrow(d, a, b, label=""):
    d.line([a, b], fill=(90, 100, 110), width=3)
    import math
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    for s in (-0.45, 0.45):
        d.line([b, (b[0] - 14 * math.cos(ang + s), b[1] - 14 * math.sin(ang + s))], fill=(90, 100, 110), width=3)
    if label:
        if a[1] == b[1]:  # horizontal: label above the line, inside the gap
            d.text((min(a[0], b[0]) + 10, a[1] - 22), label, font=font(13), fill=MUTED)
        else:
            d.text((a[0] + 8, (a[1] + b[1]) / 2 - 8), label, font=font(13), fill=MUTED)


def make_architecture(path):
    W, H = 1400, 760
    img = Image.new("RGB", (W, H), (255, 255, 255))
    d = ImageDraw.Draw(img)
    d.text((30, 20), "AI Reading Assistant (MV3) – architecture", font=font(24, True), fill=INK)
    box(d, (30, 90, 370, 290), "Current tab (user's page)", ["content.js, injected only on click", "(activeTab + scripting)", "reads <article>/<main> text", "+ the user's selection", "no fetch, no link following"], (240, 246, 255))
    box(d, (500, 90, 860, 290), "popup.html / popup.js", ["Analyze / Explain buttons", "tabs: summary, key points,", "glossary, notes", "Export .md / Copy Markdown", "renders with textContent only"], (236, 244, 240))
    box(d, (990, 90, 1370, 290), "background.js (service worker)", ["ES module, message router", "reads settings from", "chrome.storage.local", "calls lib/pipeline.js"], (255, 247, 230))
    box(d, (500, 370, 1370, 560), "lib/ (plain ES modules, unit-tested with node --test)", [], (248, 248, 250))
    left = ["clean.js → boilerplate removal, 60k-char cap", "summarize.js → TextRank sentences + keyphrases", "markdown.js → notes export", "providers/offline.js → default, no network"]
    right = ["readability.js → Flesch RE, FK grade, reading time", "glossary.js → hard terms, in-text definitions, explain", "pipeline.js → provider choice + offline fallback", "providers/anthropic.js → optional, user's own key"]
    for i, (l, r) in enumerate(zip(left, right)):
        d.text((514, 412 + i * 26), l, font=font(14), fill=(51, 65, 85))
        d.text((940, 412 + i * 26), r, font=font(14), fill=(51, 65, 85))
    box(d, (990, 610, 1370, 735), "Anthropic Messages API", ["only if the user picks the LLM engine", "and saves a key in Options", "model: claude-sonnet-5-5"], (253, 237, 237))
    box(d, (30, 370, 370, 540), "options.html / options.js", ["engine: offline | LLM", "API key (local only, never synced)", "model id, summary length"], (245, 240, 255))
    arrow(d, (500, 190), (370, 190), "inject + read")
    arrow(d, (860, 190), (990, 190), "sendMessage")
    arrow(d, (1180, 290), (1180, 370), "analyze()")
    arrow(d, (1180, 560), (1180, 610), "opt-in fetch")
    arrow(d, (370, 455), (500, 455), "storage")
    img.save(path, optimize=True)


def main():
    icons_dir = os.path.join(ROOT, "extension", "icons")
    os.makedirs(icons_dir, exist_ok=True)
    for s in (16, 32, 48, 128):
        make_icon(s).save(os.path.join(icons_dir, f"icon{s}.png"))
    docs = os.path.join(ROOT, "docs")
    os.makedirs(docs, exist_ok=True)
    analysis_path = os.path.join(ROOT, "outputs", "oskarra-salt-battery.analysis.json")
    with open(analysis_path, encoding="utf-8") as f:
        a = json.load(f)
    with open(os.path.join(ROOT, "data", "articles.json"), encoding="utf-8") as f:
        art = next(x for x in json.load(f)["articles"] if x["id"] == "oskarra-salt-battery")
    make_mockup(a, os.path.join(docs, "popup-mockup.png"), art["paragraphs"])
    make_architecture(os.path.join(docs, "architecture.png"))
    print("icons, docs/popup-mockup.png, docs/architecture.png written")


if __name__ == "__main__":
    main()
