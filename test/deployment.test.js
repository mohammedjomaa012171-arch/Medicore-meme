// Static checks for the supported Docker deployment layout.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('Docker image runs on supported Node and as an unprivileged user', () => {
  const dockerfile = read('Dockerfile');
  assert.match(dockerfile, /FROM node:24-/);
  assert.match(dockerfile, /USER node/);
  assert.match(dockerfile, /EXPOSE 8080/);
  assert.match(dockerfile, /CMD \["node", "server\/server\.js"\]/);
});

test('Docker Compose persists data and does not publish the app port publicly', () => {
  const compose = read('docker-compose.yml');
  assert.match(compose, /127\.0\.0\.1:8080:8080/);
  assert.match(compose, /medicore-data:\/data/);
  assert.match(compose, /read_only: true/);
  assert.match(compose, /no-new-privileges:true/);
});

test('Docker proxy config enables TLS termination at Caddy and persistent backups', () => {
  const config = JSON.parse(read('deploy/medicore.docker.json'));
  assert.equal(config.host, '0.0.0.0');
  assert.equal(config.port, 8080);
  assert.equal(config.dataDir, '/data');
  assert.equal(config.trustProxy, true);
  assert.equal(config.https.enabled, false);
  assert.equal(config.backup.enabled, true);
  assert.equal(config.backup.dir, 'backups');
  assert.match(read('Caddyfile'), /reverse_proxy medicore:8080/);
  assert.match(read('docker-compose.caddy.yml'), /443:443/);
});
