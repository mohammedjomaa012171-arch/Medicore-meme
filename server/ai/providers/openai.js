'use strict';

const { requestJson } = require('./http-json');

class OpenAiProvider {
  constructor(options = {}) {
    this.apiKey = options.apiKey || '';
    this.model = options.model || 'gpt-4.1-mini';
    this.request = options.request || requestJson;
  }

  async health() {
    if (!this.apiKey) return { available: false, configured: false, provider: 'OpenAI', model: this.model };
    try {
      await this.request({
        hostname: 'api.openai.com',
        path: `/v1/models/${encodeURIComponent(this.model)}`,
        headers: { Authorization: `Bearer ${this.apiKey}` },
        timeoutMs: 10000,
      });
      return { available: true, configured: true, provider: 'OpenAI', model: this.model };
    } catch {
      return { available: false, configured: true, provider: 'OpenAI', model: this.model };
    }
  }

  async chat(messages) {
    if (!this.apiKey) throw new Error('OpenAI is not configured on the MediCore server.');
    const data = await this.request({
      hostname: 'api.openai.com',
      path: '/v1/chat/completions',
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body: { model: this.model, temperature: 0.2, messages },
    });
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) throw new Error('AI provider returned an empty answer.');
    return { answer: answer.trim(), model: data.model || this.model, provider: 'openai' };
  }
}

module.exports = { OpenAiProvider };
