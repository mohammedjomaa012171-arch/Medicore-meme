// MediCore PWA configuration and cache-safety checks.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'public');
const readPublic = name => fs.readFileSync(path.join(publicDir, name), 'utf8');

test('web app manifest declares installable MediCore identity and icon sizes', () => {
  const manifest = JSON.parse(readPublic('manifest.webmanifest'));
  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.short_name, 'MediCore');

  const icons = manifest.icons || [];
  assert.ok(icons.some(icon => icon.sizes === '192x192' && icon.purpose === 'any'));
  assert.ok(icons.some(icon => icon.sizes === '512x512' && icon.purpose === 'any'));
  assert.ok(icons.some(icon => icon.sizes === '512x512' && icon.purpose === 'maskable'));

  for (const icon of icons) {
    const file = path.join(publicDir, icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(file), `manifest icon exists: ${icon.src}`);
    if (icon.type === 'image/svg+xml') {
      const svg = fs.readFileSync(file, 'utf8');
      assert.match(svg, /<svg\b/);
      assert.match(svg, /viewBox=/);
    }
  }
});

test('service worker shell cache references existing local assets only', () => {
  const worker = readPublic('sw.js');
  const match = worker.match(/const SHELL = (\[[\s\S]*?\]);/);
  assert.ok(match, 'shell asset list is declared');
  // SHELL is a JavaScript string array (single-quoted), not JSON.
  const shell = Array.from(match[1].matchAll(/'([^']+)'/g), item => item[1]);
  assert.ok(shell.includes('/manifest.webmanifest'));
  assert.ok(shell.includes('/icon-192.svg'));
  assert.ok(shell.includes('/icon-512.svg'));
  assert.ok(shell.includes('/icon-maskable.svg'));

  for (const url of shell) {
    const file = url === '/' ? path.join(publicDir, 'index.html') : path.join(publicDir, url.replace(/^\//, ''));
    assert.ok(fs.existsSync(file), `cached asset exists: ${url}`);
  }
});

test('service worker excludes API, non-GET and cross-origin requests from its cache', () => {
  const worker = readPublic('sw.js');
  assert.match(worker, /request\.method !== 'GET'/);
  assert.match(worker, /url\.origin !== self\.location\.origin/);
  assert.match(worker, /url\.pathname\.startsWith\('\/api\/'\)/);
});

test('navigation responses are cached under their own URL, not always under root', () => {
  const worker = readPublic('sw.js');
  assert.match(worker, /cache\.put\(request, response\.clone\(\)\)/);
  assert.match(worker, /caches\.match\(request\)/);
  assert.match(worker, /caches\.match\('\/'\)/);
});
