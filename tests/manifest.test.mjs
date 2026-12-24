import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXT } from './helpers.mjs';

const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));

function pngSize(file) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.subarray(1, 4).toString('ascii'), 'PNG', `${file} is a PNG`);
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

test('manifest is valid MV3 with only activeTab, storage and scripting', () => {
  assert.equal(manifest.manifest_version, 3);
  for (const k of ['name', 'version', 'description']) assert.equal(typeof manifest[k], 'string');
  assert.match(manifest.version, /^\d+(\.\d+){0,3}$/);
  assert.ok(manifest.description.length <= 132, 'Chrome limits description to 132 chars');
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'storage']);
  assert.equal(manifest.host_permissions, undefined, 'no host permissions');
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined, 'content script is injected on click only, never on every page');
  assert.ok(!JSON.stringify(manifest).includes('<all_urls>'));
  assert.equal(manifest.background.type, 'module');
  assert.ok(!manifest.content_security_policy.extension_pages.includes('unsafe'), 'no unsafe-eval / unsafe-inline');
});

test('every file the manifest and pages reference exists; icons have the declared sizes', () => {
  const files = [manifest.action.default_popup, manifest.options_page, manifest.background.service_worker, 'content.js'];
  for (const f of files) assert.ok(fs.existsSync(path.join(EXT, f)), f);
  for (const [size, f] of Object.entries({ ...manifest.icons, ...manifest.action.default_icon })) {
    assert.deepEqual(pngSize(path.join(EXT, f)), [Number(size), Number(size)], f);
  }
  // scripts/styles referenced from the HTML pages
  for (const page of ['popup.html', 'options.html']) {
    const html = fs.readFileSync(path.join(EXT, page), 'utf8');
    for (const [, ref] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) assert.ok(fs.existsSync(path.join(EXT, ref)), `${page} -> ${ref}`);
    assert.ok(!/<script(?![^>]*src=)[^>]*>/.test(html), `${page}: no inline scripts (CSP)`);
  }
  // relative ES-module imports resolve
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(EXT).filter((f) => f.endsWith('.js'))) {
    for (const [, ref] of fs.readFileSync(f, 'utf8').matchAll(/from '(\.[^']+)'/g)) assert.ok(fs.existsSync(path.resolve(path.dirname(f), ref)), `${f} -> ${ref}`);
  }
});
