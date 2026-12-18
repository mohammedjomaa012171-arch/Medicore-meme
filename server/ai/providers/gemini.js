'use strict';

const { requestJson } = require('./http-json');

function modelPath(model) {
  const clean = String(model || '').replace(/^models\//, '');
  if (!/^[A-Za-z0-9._:-]{1,120}$/.test(clean)) throw new Error('Gemini model name is invalid.');
  return `models/${encodeURIComponent(clean)}`;
}

class GeminiProvider {
  constructor(options = {}) {
    this.apiKey = options.apiKey || '';
    this.model = options.model || 'gemini-2.5-flash';
    this.request = options.request || requestJson;
  }

  async health() {
    if (!this.apiKey) return { available: false, configured: false, provider: 'Google Gemini', model: this.model };
    try {
      await this.request({
        hostname: 'generativelanguage.googleapis.com',
        path: `/v1beta/${modelPath(this.model)}`,
        headers: { 'x-goog-api-key': this.apiKey },
        timeoutMs: 10000,
      });
      return { available: true, configured: true, provider: 'Google Gemini', model: this.model };
    } catch {
      return { available: false, configured: true, provider: 'Google Gemini', model: this.model };
    }
  }

  async chat(messages) {
    if (!this.apiKey) throw new Error('Google Gemini is not configured on the MediCore server.');
    const system = messages.find(message => message.role === 'system')?.content;
    const contents = messages.filter(message => message.role !== 'system').map(message => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));
    const data = await this.request({
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/${modelPath(this.model)}:generateContent`,
      method: 'POST',
      headers: { 'x-goog-api-key': this.apiKey },
      body: {
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents,
        generationConfig: { temperature: 0.2 },
      },
    });
    const answer = data?.candidates?.[0]?.content?.parts
      ?.map(part => typeof part.text === 'string' ? part.text : '').join('');
    if (typeof answer !== 'string' || !answer.trim()) throw new Error('AI provider returned an empty answer.');
    return { answer: answer.trim(), model: this.model, provider: 'gemini' };
  }
}

module.exports = { GeminiProvider, modelPath };
