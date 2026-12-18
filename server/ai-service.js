'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const { OllamaProvider } = require('./ai/providers/ollama');

const MAX_BODY = 1024 * 1024;

function authorized(req, expected) {
  const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length
    && crypto.timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('Request body is too large.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('Invalid JSON request.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function send(res, status, value) {
  const payload = Buffer.from(JSON.stringify(value));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

function createAiService({ provider, token }) {
  if (!provider || typeof provider.chat !== 'function' || typeof provider.embed !== 'function' || typeof provider.health !== 'function') {
    throw new Error('AI provider must implement health, chat, and embed.');
  }
  if (typeof token !== 'string' || token.length < 32) throw new Error('A 32-character local AI service token is required.');

  return http.createServer(async (req, res) => {
    try {
      if (!authorized(req, token)) return send(res, 401, { error: 'Unauthorized local AI service request.' });
      if (req.method === 'GET' && req.url === '/health') return send(res, 200, await provider.health());
      if (req.method !== 'POST' || !['/v1/chat', '/v1/embed'].includes(req.url)) {
        return send(res, 404, { error: 'Not found.' });
      }
      const body = await readJson(req);
      if (req.url === '/v1/chat') {
        if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 32
          || body.messages.some(message => !message || !['system', 'user', 'assistant'].includes(message.role)
            || typeof message.content !== 'string' || message.content.length > 100000)) {
          return send(res, 400, { error: 'Invalid chat messages.' });
        }
        return send(res, 200, await provider.chat(body.messages));
      }
      if (!Array.isArray(body.input) || body.input.length < 1 || body.input.length > 32
        || body.input.some(text => typeof text !== 'string' || text.length > 10000)) {
        return send(res, 400, { error: 'Invalid embedding input.' });
      }
      return send(res, 200, await provider.embed(body.input));
    } catch (error) {
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 502;
      send(res, status, { error: error.message || 'Local AI service request failed.' });
    }
  });
}

function start() {
  const token = process.env.MEDICORE_AI_SERVICE_TOKEN;
  const port = Number(process.env.MEDICORE_AI_SERVICE_PORT || 8091);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Local AI service port is invalid.');
  const provider = new OllamaProvider({
    baseUrl: process.env.OLLAMA_BASE_URL || process.env.MEDICORE_OLLAMA_URL,
    model: process.env.MEDICORE_OLLAMA_MODEL,
    embeddingModel: process.env.MEDICORE_OLLAMA_EMBED_MODEL,
  });
  const service = createAiService({ provider, token });
  service.listen(port, '127.0.0.1', () => console.log(`MediCore local AI service listening on 127.0.0.1:${port}`));
  return service;
}

if (require.main === module) {
  try { start(); }
  catch (error) {
    console.error('[ai-service] Startup failed:', error.message);
    process.exitCode = 1;
  }
}

module.exports = { createAiService, start };
