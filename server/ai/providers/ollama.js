'use strict';

const http = require('node:http');

const MAX_RESPONSE = 2 * 1024 * 1024;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function localBaseUrl(value) {
  let url;
  try { url = new URL(value || 'http://127.0.0.1:11434'); }
  catch { throw new Error('Ollama URL is invalid.'); }
  if (url.protocol !== 'http:' || !LOOPBACK_HOSTS.has(url.hostname)) {
    throw new Error('Ollama must be an HTTP service on this computer; remote providers are not permitted.');
  }
  return url;
}

function request(baseUrl, method, pathname, body, timeoutMs = 180000) {
  const url = new URL(pathname, baseUrl);
  const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const req = http.request(url, {
      method,
      headers: payload ? {
        'Content-Type': 'application/json',
        'Content-Length': payload.length,
      } : {},
    }, res => {
      const chunks = [];
      let size = 0;
      res.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_RESPONSE) {
          req.destroy(new Error('Local AI provider response exceeded the allowed size.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { reject(new Error('Local AI provider returned an invalid response.')); return; }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(typeof data.error === 'string' ? data.error.slice(0, 300) : 'Local AI provider request failed.'));
          return;
        }
        resolve(data);
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('Local AI provider timed out.')));
    req.on('error', error => reject(error));
    if (payload) req.write(payload);
    req.end();
  });
}

class OllamaProvider {
  constructor(options = {}) {
    this.baseUrl = localBaseUrl(options.baseUrl);
    this.model = String(options.model || 'qwen2.5:7b');
    this.embeddingModel = String(options.embeddingModel || 'nomic-embed-text');
  }

  async health() {
    try {
      const result = await request(this.baseUrl, 'GET', '/api/tags', undefined, 5000);
      const models = Array.isArray(result.models) ? result.models.map(x => x.name).filter(Boolean) : [];
      return {
        available: true,
        provider: 'Ollama (local)',
        model: this.model,
        model_installed: models.includes(this.model),
        embedding_model: this.embeddingModel,
        embedding_model_installed: models.includes(this.embeddingModel),
      };
    } catch {
      return {
        available: false,
        provider: 'Ollama (local)',
        model: this.model,
        model_installed: false,
        embedding_model: this.embeddingModel,
        embedding_model_installed: false,
      };
    }
  }

  async chat(messages) {
    const result = await request(this.baseUrl, 'POST', '/api/chat', {
      model: this.model,
      messages,
      stream: false,
      options: { temperature: 0.2 },
    });
    const answer = result.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) throw new Error('Local AI provider returned an empty answer.');
    return { answer: answer.trim(), model: result.model || this.model, provider: 'ollama-local' };
  }

  async embed(input) {
    const texts = Array.isArray(input) ? input : [input];
    if (!texts.length || texts.some(x => typeof x !== 'string' || x.length > 10000)) {
      throw new Error('Embedding input must contain text strings up to 10000 characters.');
    }
    const result = await request(this.baseUrl, 'POST', '/api/embed', {
      model: this.embeddingModel,
      input: texts,
    });
    if (!Array.isArray(result.embeddings) || result.embeddings.length !== texts.length
      || result.embeddings.some(vector => !Array.isArray(vector) || vector.some(value => !Number.isFinite(value)))) {
      throw new Error('Local AI provider returned invalid embeddings.');
    }
    return { embeddings: result.embeddings, model: result.model || this.embeddingModel };
  }
}

module.exports = { OllamaProvider, localBaseUrl };
