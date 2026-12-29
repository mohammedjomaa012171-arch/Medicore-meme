// MediCore CMMS - shared client for the optional external language model.
// Used by the web assistant and the WhatsApp channel. Never logs message content.
//
// Providers (MEDICORE_AI_PROVIDER):
//   openai     (default) OpenAI chat completions        key: MEDICORE_AI_API_KEY or OPENAI_API_KEY
//   anthropic  Anthropic Messages API                    key: MEDICORE_AI_API_KEY or ANTHROPIC_API_KEY
//   custom     any OpenAI-compatible server (for example a local Ollama / vLLM serving MedGemma
//              inside the hospital network)               MEDICORE_AI_BASE_URL, key optional
// MEDICORE_AI_MODEL overrides the default model of the chosen provider.
'use strict';

const https = require('node:https');
const http = require('node:http');

const provider = env => String(env.MEDICORE_AI_PROVIDER || 'openai').toLowerCase();
function aiKey(env) {
  const p = provider(env);
  if (p === 'custom') return env.MEDICORE_AI_BASE_URL ? (env.MEDICORE_AI_API_KEY || 'local') : '';
  if (p === 'anthropic') return env.MEDICORE_AI_API_KEY || env.ANTHROPIC_API_KEY || '';
  return env.MEDICORE_AI_API_KEY || env.OPENAI_API_KEY || '';
}
const DEFAULT_MODEL = { openai: 'gpt-4.1-mini', anthropic: 'claude-sonnet-5-5', custom: 'medgemma' };
function aiModel(env) { return env.MEDICORE_AI_MODEL || DEFAULT_MODEL[provider(env)] || DEFAULT_MODEL.openai; }
// True when questions stay inside the hospital network (a custom server on a private/local address).
function aiIsLocal(env) {
  if (provider(env) !== 'custom' || !env.MEDICORE_AI_BASE_URL) return false;
  try { const h = new URL(env.MEDICORE_AI_BASE_URL).hostname; return /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.endsWith('.local'); } catch { return false; }
}

// Pure: describes the HTTP request for the chosen provider (testable without a network).
function buildRequest(messages, env, options = {}) {
  const p = provider(env); const key = aiKey(env);
  if (p === 'anthropic') {
    const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n') + (options.json ? '\nReply with a single JSON object and nothing else.' : '');
    const turns = messages.filter(m => m.role !== 'system');
    return { url: new URL('https://api.anthropic.com/v1/messages'), headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: { model: aiModel(env), max_tokens: 1024, temperature: 0.3, system, messages: turns }, parse: d => d?.content?.find(c => c.type === 'text')?.text };
  }
  const base = p === 'custom' ? String(env.MEDICORE_AI_BASE_URL).replace(/\/+$/, '') : 'https://api.openai.com/v1';
  const body = { model: aiModel(env), temperature: 0.3, messages };
  if (options.json && p === 'openai') body.response_format = { type: 'json_object' };
  return { url: new URL(base + '/chat/completions'), headers: key && key !== 'local' ? { Authorization: 'Bearer ' + key } : {}, body, parse: d => d?.choices?.[0]?.message?.content };
}

// options.json: ask the model to return a JSON object.
function callModel(messages, env, options = {}) {
  const r = buildRequest(messages, env, options);
  const payload = JSON.stringify(r.body);
  const lib = r.url.protocol === 'http:' ? http : https;
  return new Promise((resolve, reject) => {
    const req = lib.request({
      hostname: r.url.hostname, port: r.url.port || undefined, path: r.url.pathname, method: 'POST',
      headers: { ...r.headers, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { reject(new Error('invalid model response')); return; }
        const text = r.parse(data);
        if (res.statusCode < 200 || res.statusCode >= 300 || typeof text !== 'string' || !text.trim()) {
          reject(new Error('model request failed with HTTP ' + res.statusCode));
          return;
        }
        resolve(text.trim());
      });
    });
    req.setTimeout(30000, () => req.destroy(new Error('model request timed out')));
    req.on('error', reject);
    req.end(payload);
  });
}

module.exports = { aiKey, aiModel, aiIsLocal, buildRequest, callModel, provider };
