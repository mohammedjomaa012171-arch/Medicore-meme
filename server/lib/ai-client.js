// MediCore CMMS - shared client for the OpenAI-compatible chat API.
// Used by the web assistant and the WhatsApp channel. Never logs message content.
'use strict';

const https = require('node:https');

function aiKey(env) { return env.MEDICORE_AI_API_KEY || env.OPENAI_API_KEY || ''; }
function aiModel(env) { return env.MEDICORE_AI_MODEL || 'gpt-4.1-mini'; }

// options.json: ask the model to return a JSON object.
function callModel(messages, env, options = {}) {
  const apiKey = aiKey(env);
  const body = { model: aiModel(env), temperature: 0.3, messages };
  if (options.json) body.response_format = { type: 'json_object' };
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.openai.com',
      path: '/v1/chat/completions',
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { reject(new Error('invalid model response')); return; }
        const text = data?.choices?.[0]?.message?.content;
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

module.exports = { aiKey, aiModel, callModel };
