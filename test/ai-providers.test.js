'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { GeminiProvider } = require('../server/ai/providers/gemini');
const { OpenAiProvider } = require('../server/ai/providers/openai');
const { ProviderManager, normalizeProvider } = require('../server/ai/provider-manager');

test('Gemini sends its credential only in a header and maps MediCore chat messages', async () => {
  const calls = [];
  const provider = new GeminiProvider({
    apiKey: 'gemini-test-key',
    model: 'gemini-test-model',
    request: async options => {
      calls.push(options);
      if (options.method === 'POST') {
        return { candidates: [{ content: { parts: [{ text: 'Advisory ' }, { text: 'answer.' }] } }] };
      }
      return { name: 'models/gemini-test-model' };
    },
  });
  assert.equal((await provider.health()).available, true);
  const result = await provider.chat([
    { role: 'system', content: 'System rules.' },
    { role: 'user', content: 'Check the manual.' },
    { role: 'assistant', content: 'Earlier answer.' },
  ]);
  assert.deepEqual(result, { answer: 'Advisory answer.', model: 'gemini-test-model', provider: 'gemini' });
  assert.equal(calls[0].headers['x-goog-api-key'], 'gemini-test-key');
  assert.equal(calls[0].path.includes('gemini-test-key'), false);
  assert.deepEqual(calls[1].body.systemInstruction, { parts: [{ text: 'System rules.' }] });
  assert.deepEqual(calls[1].body.contents.map(item => item.role), ['user', 'model']);
});

test('Gemini rejects missing credentials and empty provider answers', async () => {
  const unconfigured = new GeminiProvider({ model: 'gemini-test-model' });
  assert.equal((await unconfigured.health()).configured, false);
  await assert.rejects(unconfigured.chat([{ role: 'user', content: 'Question' }]), /not configured/);

  const empty = new GeminiProvider({
    apiKey: 'key',
    model: 'gemini-test-model',
    request: async () => ({ candidates: [{ content: { parts: [] } }] }),
  });
  await assert.rejects(empty.chat([{ role: 'user', content: 'Question' }]), /empty answer/);
  const unavailable = new GeminiProvider({
    apiKey: 'key',
    request: async () => { throw new Error('simulated unavailable provider'); },
  });
  assert.equal((await unavailable.health()).available, false);
});

test('OpenAI retains its compatible chat API and never returns its credential', async () => {
  const calls = [];
  const provider = new OpenAiProvider({
    apiKey: 'openai-test-key',
    model: 'gpt-test-model',
    request: async options => {
      calls.push(options);
      if (options.method === 'POST') return { model: 'gpt-test-model', choices: [{ message: { content: 'Verified advisory.' } }] };
      return { id: 'gpt-test-model' };
    },
  });
  assert.equal((await provider.health()).available, true);
  const answer = await provider.chat([{ role: 'user', content: 'Question' }]);
  assert.deepEqual(answer, { answer: 'Verified advisory.', model: 'gpt-test-model', provider: 'openai' });
  assert.equal(calls[0].headers.Authorization, 'Bearer openai-test-key');
  assert.doesNotMatch(JSON.stringify([await provider.health(), answer]), /openai-test-key/);
});

test('OpenAI fails closed for missing keys, provider errors, and empty answers', async () => {
  const unconfigured = new OpenAiProvider();
  assert.equal((await unconfigured.health()).configured, false);
  await assert.rejects(unconfigured.chat([{ role: 'user', content: 'Question' }]), /not configured/);

  const failed = new OpenAiProvider({
    apiKey: 'key',
    request: async () => { throw Object.assign(new Error('upstream failure'), { status: 429 }); },
  });
  await assert.rejects(failed.chat([{ role: 'user', content: 'Question' }]), /upstream failure/);
  const empty = new OpenAiProvider({ apiKey: 'key', request: async () => ({ choices: [] }) });
  await assert.rejects(empty.chat([{ role: 'user', content: 'Question' }]), /empty answer/);
});

test('provider manager selects server configuration and reports no secrets', async () => {
  const values = new Map([
    ['medicore_ai_provider', 'gemini'],
    ['medicore_ai_model_gemini', 'gemini-db-model'],
    ['medicore_ai_enabled', '1'],
  ]);
  const ctx = { db: { prepare: () => ({ get: key => values.has(key) ? { value: values.get(key) } : undefined }) } };
  const localProvider = {
    async health() { return { available: true, model_installed: true, model: 'local-model' }; },
    async chat() { return { answer: 'local' }; },
    async embed() { return { embeddings: [] }; },
  };
  const manager = new ProviderManager({
    env: { GEMINI_API_KEY: 'never-return-this', OPENAI_API_KEY: '' },
    localProvider,
    request: async options => options.method === 'GET' ? { name: 'models/gemini-db-model' }
      : { candidates: [{ content: { parts: [{ text: 'ok' }] } }] },
  });
  assert.equal(manager.activeProvider(ctx), 'gemini');
  assert.equal(manager.isEnabled(ctx), true);
  assert.equal(manager.model('gemini', ctx), 'gemini-db-model');
  const status = await manager.status(ctx);
  assert.equal(status.active_provider, 'gemini');
  assert.equal(status.providers.find(provider => provider.id === 'gemini').available, true);
  assert.equal(status.providers.find(provider => provider.id === 'ollama').available, true);
  assert.doesNotMatch(JSON.stringify(status), /never-return-this/);
  assert.equal(normalizeProvider('local'), 'ollama');
  assert.equal(normalizeProvider('external'), 'openai');
  assert.throws(() => normalizeProvider('unknown'), { status: 400 });

  const envManaged = new ProviderManager({
    env: { MEDICORE_AI_PROVIDER: 'gemini', MEDICORE_AI_MODEL: 'gemini-env-model' },
    localProvider,
  });
  assert.equal(envManaged.model('gemini', ctx), 'gemini-env-model');
  assert.equal(envManaged.model('ollama', ctx), 'qwen2.5:7b');
});

test('disabled MediCore AI does not probe any provider until explicitly tested by an administrator', async () => {
  let probes = 0;
  const ctx = { db: { prepare: () => ({ get: () => ({ value: '0' }) }) } };
  const manager = new ProviderManager({
    env: { MEDICORE_AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'test-key' },
    localProvider: {
      async health() { probes++; return { available: true, model_installed: true }; },
      async chat() {},
      async embed() {},
    },
    request: async () => { probes++; return { name: 'models/test' }; },
  });
  const status = await manager.status(ctx);
  assert.equal(status.ai_enabled, false);
  assert.equal(status.enabled, false);
  assert.equal(probes, 0);
});
