// Static checks for the supported Windows deployment package.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('Windows launcher starts the MediCore Node.js server', () => {
  const launcher = read('start-libre.cmd');
  assert.match(launcher, /node server\\server\.js/i);
  assert.match(launcher, /Node\.js 24 or later/i);
});

test('Windows installer registers a protected scheduled startup task', () => {
  const installer = read('scripts/install-windows.ps1');
  assert.match(installer, /New-ScheduledTaskAction/);
  assert.match(installer, /New-ScheduledTaskTrigger -AtStartup/);
  assert.match(installer, /New-ScheduledTaskPrincipal -UserId 'SYSTEM'/);
  assert.match(installer, /New-NetFirewallRule/);
  assert.match(installer, /RestartCount 999/);
});

test('Windows release builder contains only Windows launch instructions', () => {
  const builder = read('scripts/build-release.ps1');
  assert.match(builder, /start-libre\.cmd/);
  assert.match(builder, /install-windows\.ps1/);
  assert.doesNotMatch(builder, /install-linux\.sh|start-libre\.sh|Linux:/i);
  assert.doesNotMatch(read('README.md'), /Linux|Docker/i);
  assert.doesNotMatch(read('docs/INSTALL.md'), /Linux|macOS|systemd/i);
});
