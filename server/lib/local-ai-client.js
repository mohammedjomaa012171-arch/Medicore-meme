'use strict';

const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

let client = { port: null, token: null, child: null };
const MAX_RESPONSE = 2 * 1024 * 1024;
const RUNTIME_ENV_KEYS = ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'ComSpec', 'PATHEXT'];

function serviceEnvironment(source = process.env, service = {}) {
  const env = {};
  for (const name of RUNTIME_ENV_KEYS) {
    const key = Object.keys(source).find(candidate => candidate.toUpperCase() === name.toUpperCase());
    if (key) env[name] = source[key];
  }
  return { ...env, ...service };
}

function start(options = {}) {
  if (client.child && client.child.exitCode == null) return;
  const port = Number(options.port || process.env.MEDICORE_AI_SERVICE_PORT || 8091);
  const token = crypto.randomBytes(32).toString('hex');
  const childEnv = serviceEnvironment(process.env, {
    MEDICORE_AI_SERVICE_PORT: String(port),
    MEDICORE_AI_SERVICE_TOKEN: token,
    MEDICORE_OLLAMA_URL: process.env.OLLAMA_BASE_URL || process.env.MEDICORE_OLLAMA_URL || options.ollamaUrl || 'http://127.0.0.1:11434',
    MEDICORE_OLLAMA_MODEL: process.env.MEDICORE_OLLAMA_MODEL || options.model || 'qwen2.5:7b',
    MEDICORE_OLLAMA_EMBED_MODEL: process.env.MEDICORE_OLLAMA_EMBED_MODEL || options.embeddingModel || 'nomic-embed-text',
  });
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'ai-service.js')], {
    cwd: path.join(__dirname, '..', '..'),
    windowsHide: true,
    env: childEnv,
    stdio: 'ignore',
  });
  child.on('error', error => console.error('[ai-service] Could not start local AI service:', error.message));
  child.on('exit', (code, signal) => {
    if (client.child === child) client = { port, token, child: null };
    if (code !== 0) console.error(`[ai-service] Local AI service exited (${signal || code}).`);
  });
  client = { port, token, child };
}

function request(route, body, timeoutMs = 180000) {
  if (!client.port || !client.token) return Promise.reject(new Error('Local AI service has not been started.'));
  const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: client.port,
      path: route,
      method: payload ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${client.token}`,
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}),
      },
    }, res => {
      const chunks = [];
      let size = 0;
      res.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_RESPONSE) {
          req.destroy(new Error('Local AI service response exceeded the allowed size.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { reject(new Error('Local AI service returned an invalid response.')); return; }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(data.error || 'Local AI service request failed.'));
          return;
        }
        resolve(data);
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('Local AI service timed out.')));
    req.on('error', error => reject(error));
    if (payload) req.write(payload);
    req.end();
  });
}

function health() { return request('/health', undefined, 6000); }
function chat(messages) { return request('/v1/chat', { messages }); }
function embed(input) { return request('/v1/embed', { input }, 60000); }

function stop() {
  if (client.child && client.child.exitCode == null) client.child.kill();
  client = { port: null, token: null, child: null };
}

module.exports = { start, health, chat, embed, stop, request, serviceEnvironment };
