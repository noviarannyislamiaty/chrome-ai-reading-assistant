import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const EXT = path.join(ROOT, 'extension');
export const articles = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/articles.json'), 'utf8')).articles;
export const extractionFor = (a) => ({
  title: a.title,
  url: `https://demo.invalid/${a.id}`,
  blocks: [{ type: 'h1', text: a.title }, ...a.paragraphs.map((text) => ({ type: 'p', text }))],
});

/** Minimal fake DOM (tag/role selectors only) for testing content.js without a browser. */
export class FakeEl {
  constructor(tag, attrs = {}, children = [], text = '') {
    this.tagName = tag.toUpperCase();
    this.attrs = attrs;
    this.children = children;
    this.ownText = text;
    this.parent = null;
    for (const c of children) c.parent = this;
  }
  get textContent() {
    return this.ownText + this.children.map((c) => c.textContent).join(' ');
  }
  matches(sel) {
    return sel.split(',').map((s) => s.trim()).some((s) => {
      const m = s.match(/^([a-z0-9]*)(?:\[([a-z-]+)="([^"]*)"\])?$/i);
      if (!m) return false;
      const [, tag, attr, val] = m;
      if (tag && tag.toUpperCase() !== this.tagName) return false;
      if (attr && this.attrs[attr] !== val) return false;
      return true;
    });
  }
  *walk() {
    for (const c of this.children) {
      yield c;
      yield* c.walk();
    }
  }
  querySelectorAll(sel) {
    return [...this.walk()].filter((e) => e.matches(sel));
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
  closest(sel) {
    for (let e = this; e; e = e.parent) if (e.matches(sel)) return e;
    return null;
  }
}
export const h = (tag, attrs, ...kids) => {
  const children = kids.filter((k) => typeof k !== 'string');
  const text = kids.filter((k) => typeof k === 'string').join(' ');
  return new FakeEl(tag, attrs || {}, children, text);
};
