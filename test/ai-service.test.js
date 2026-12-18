'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { OllamaProvider, localBaseUrl } = require('../server/ai/providers/ollama');
const { createAiService } = require('../server/ai-service');
const { serviceEnvironment } = require('../server/lib/local-ai-client');

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test('Ollama provider rejects remote endpoints to keep inference local', () => {
  assert.throws(() => localBaseUrl('https://api.example.com'), /must be an HTTP service on this computer/);
  assert.throws(() => localBaseUrl('http://192.0.2.10:11434'), /must be an HTTP service on this computer/);
  assert.equal(localBaseUrl('http://127.0.0.1:11434').hostname, '127.0.0.1');
});

test('local AI child receives only runtime variables and cannot inherit provider credentials', () => {
  const env = serviceEnvironment({
    PATH: 'C:\\Windows\\System32',
    SystemRoot: 'C:\\Windows',
    GEMINI_API_KEY: 'test-gemini-secret',
    MEDICORE_AI_API_KEY: 'test-openai-secret',
    OPENAI_API_KEY: 'test-openai-secret',
    LIBRE_CONFIG: 'C:\\MediCore\\config\\libre.config.json',
    SMTP_PASSWORD: 'test-mail-secret',
  }, { MEDICORE_AI_SERVICE_TOKEN: 'random-in-memory-token' });
  assert.equal(env.PATH, 'C:\\Windows\\System32');
  assert.equal(env.SystemRoot, 'C:\\Windows');
  assert.equal(env.MEDICORE_AI_SERVICE_TOKEN, 'random-in-memory-token');
  assert.equal(env.GEMINI_API_KEY, undefined);
  assert.equal(env.MEDICORE_AI_API_KEY, undefined);
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.LIBRE_CONFIG, undefined);
  assert.equal(env.SMTP_PASSWORD, undefined);
});

test('Ollama provider uses local tags, chat, and embedding endpoints', async t => {
  const calls = [];
  const ollama = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null;
    calls.push({ method: req.method, url: req.url, body });
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'qwen2.5:7b' }, { name: 'nomic-embed-text' }] }));
    if (req.url === '/api/chat') return res.end(JSON.stringify({ model: body.model, message: { content: 'Local advisory response.' } }));
    if (req.url === '/api/embed') return res.end(JSON.stringify({ model: body.model, embeddings: body.input.map(() => [0.1, 0.2]) }));
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'not found' }));
  });
  const baseUrl = await listen(ollama);
  t.after(() => new Promise(resolve => ollama.close(resolve)));

  const provider = new OllamaProvider({ baseUrl });
  const health = await provider.health();
  assert.equal(health.available, true);
  assert.equal(health.model_installed, true);
  assert.equal(health.embedding_model_installed, true);

  const answer = await provider.chat([{ role: 'user', content: 'Check the manual.' }]);
  assert.equal(answer.answer, 'Local advisory response.');
  assert.equal(answer.provider, 'ollama-local');

  const embedded = await provider.embed(['battery inspection', 'leakage current']);
  assert.deepEqual(embedded.embeddings, [[0.1, 0.2], [0.1, 0.2]]);
  assert.deepEqual(calls.map(call => call.url), ['/api/tags', '/api/chat', '/api/embed']);
  assert.equal(calls[1].body.stream, false);
});

test('local AI service requires its private token and validates provider requests', async t => {
  const provider = {
    async health() { return { available: true, model_installed: true, provider: 'Ollama (local)' }; },
    async chat(messages) { return { answer: messages.at(-1).content, model: 'test-local', provider: 'ollama-local' }; },
    async embed(input) { return { embeddings: input.map(() => [1]), model: 'test-embedding' }; },
  };
  const token = 'test-local-ai-service-token-not-a-secret';
  const service = createAiService({ provider, token });
  const baseUrl = await listen(service);
  t.after(() => new Promise(resolve => service.close(resolve)));

  const denied = await fetch(baseUrl + '/health');
  assert.equal(denied.status, 401);
  const health = await fetch(baseUrl + '/health', { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(health.status, 200);
  assert.equal((await health.json()).model_installed, true);

  const invalidChat = await fetch(baseUrl + '/v1/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'tool', content: 'No' }] }),
  });
  assert.equal(invalidChat.status, 400);

  const chat = await fetch(baseUrl + '/v1/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Local only' }] }),
  });
  assert.equal(chat.status, 200);
  assert.equal((await chat.json()).answer, 'Local only');

  const embed = await fetch(baseUrl + '/v1/embed', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: ['manual text'] }),
  });
  assert.equal(embed.status, 200);
  assert.deepEqual((await embed.json()).embeddings, [[1]]);
});

test('local AI service refuses missing or weak service tokens', () => {
  const provider = { health() {}, chat() {}, embed() {} };
  assert.throws(() => createAiService({ provider, token: '' }), /token is required/);
  assert.throws(() => createAiService({ provider, token: 'short' }), /token is required/);
});
