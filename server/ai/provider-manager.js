'use strict';

const localAiClient = require('../lib/local-ai-client');
const { GeminiProvider } = require('./providers/gemini');
const { OpenAiProvider } = require('./providers/openai');

const PROVIDERS = Object.freeze({
  ollama: { label: 'Ollama (local)', external: false },
  gemini: { label: 'Google Gemini', external: true },
  openai: { label: 'OpenAI', external: true },
});

function setting(ctx, key, fallback) {
  if (!ctx?.db || typeof ctx.db.prepare !== 'function') return fallback;
  const statement = ctx.db.prepare('SELECT value FROM settings WHERE key = ?');
  if (typeof statement.get !== 'function') return fallback;
  const row = statement.get(key);
  return row ? row.value : fallback;
}

function normalizeProvider(value) {
  const id = String(value || '').trim().toLowerCase();
  if (id === 'local') return 'ollama';
  if (id === 'external') return 'openai';
  if (!Object.hasOwn(PROVIDERS, id)) {
    const error = new Error('Choose Ollama, Google Gemini, or OpenAI.');
    error.status = 400;
    throw error;
  }
  return id;
}

class ProviderManager {
  constructor(options = {}) {
    this.env = options.env || process.env;
    this.localProvider = options.localProvider || localAiClient;
    this.request = options.request;
  }

  activeProvider(ctx) {
    return normalizeProvider(this.env.MEDICORE_AI_PROVIDER || setting(ctx, 'medicore_ai_provider', 'ollama'));
  }

  isEnabled(ctx) {
    if (/^(0|false|off)$/i.test(String(this.env.MEDICORE_AI_ENABLED || ''))) return false;
    return setting(ctx, 'medicore_ai_enabled', '1') !== '0';
  }

  configured(id) {
    if (id === 'ollama') return true;
    if (id === 'gemini') return Boolean(this.env.GEMINI_API_KEY);
    return Boolean(this.env.MEDICORE_AI_API_KEY || this.env.OPENAI_API_KEY);
  }

  model(id, ctx) {
    const active = this.activeProvider(ctx);
    if (id === 'ollama') {
      return this.env.MEDICORE_OLLAMA_MODEL
        || (active === 'ollama' ? this.env.MEDICORE_AI_MODEL : null)
        || 'qwen2.5:7b';
    }
    if (active === id && this.env.MEDICORE_AI_MODEL) return this.env.MEDICORE_AI_MODEL;
    const stored = setting(ctx, `medicore_ai_model_${id}`, null);
    if (stored) return stored;
    return id === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4.1-mini';
  }

  get(id, ctx) {
    const providerId = normalizeProvider(id);
    if (providerId === 'ollama') return this.localProvider;
    if (providerId === 'gemini') {
      return new GeminiProvider({
        apiKey: this.env.GEMINI_API_KEY,
        model: this.model(providerId, ctx),
        request: this.request,
      });
    }
    return new OpenAiProvider({
      apiKey: this.env.MEDICORE_AI_API_KEY || this.env.OPENAI_API_KEY,
      model: this.model(providerId, ctx),
      request: this.request,
    });
  }

  async status(ctx) {
    const active = this.activeProvider(ctx);
    const aiEnabled = this.isEnabled(ctx);
    const providers = Object.entries(PROVIDERS).map(([id, details]) => ({
      id,
      label: details.label,
      external: details.external,
      configured: this.configured(id),
      selected: id === active,
      model: this.model(id, ctx),
      available: null,
    }));
    let activeHealth = {
      available: false,
      configured: this.configured(active),
      provider: PROVIDERS[active].label,
      model: this.model(active, ctx),
    };
    if (aiEnabled) {
      try {
        activeHealth = await this.get(active, ctx).health();
        const row = providers.find(provider => provider.id === active);
        row.available = Boolean(activeHealth.available && (active !== 'ollama' || activeHealth.model_installed));
      } catch {
        providers.find(provider => provider.id === active).available = false;
      }
    }
    let localHealth = active === 'ollama' ? activeHealth : null;
    if (!localHealth && aiEnabled) {
      try { localHealth = await this.localProvider.health(); }
      catch {
        localHealth = {
          available: false,
          model: this.model('ollama', ctx),
          model_installed: false,
          embedding_model: this.env.MEDICORE_OLLAMA_EMBED_MODEL || 'nomic-embed-text',
          embedding_model_installed: false,
        };
      }
      const localRow = providers.find(provider => provider.id === 'ollama');
      localRow.available = Boolean(localHealth.available && localHealth.model_installed);
      localRow.model = localHealth.model || localRow.model;
    }
    if (!localHealth) {
      localHealth = {
        available: false,
        provider: PROVIDERS.ollama.label,
        model: this.model('ollama', ctx),
        model_installed: false,
        embedding_model: this.env.MEDICORE_OLLAMA_EMBED_MODEL || 'nomic-embed-text',
        embedding_model_installed: false,
      };
    }
    const activeModel = activeHealth.model || this.model(active, ctx);
    providers.find(provider => provider.id === active).model = activeModel;
    const local = localHealth;
    return {
      enabled: aiEnabled && Boolean(activeHealth.available)
        && (active !== 'ollama' || Boolean(activeHealth.model_installed)),
      active_provider: active,
      provider: { id: active, label: PROVIDERS[active].label, model: activeModel, external: PROVIDERS[active].external },
      providers,
      local,
      external_available: providers.some(provider => provider.external && provider.configured),
      ai_enabled: aiEnabled,
      privacy: 'Ollama inference stays on this computer. Gemini and OpenAI receive information only after explicit per-request consent.',
    };
  }

  async test(id, ctx) {
    const providerId = normalizeProvider(id);
    const result = await this.get(providerId, ctx).health();
    return {
      id: providerId,
      provider: PROVIDERS[providerId].label,
      model: result.model || this.model(providerId, ctx),
      configured: this.configured(providerId),
      available: Boolean(result.available && (providerId !== 'ollama' || result.model_installed)),
    };
  }
}

module.exports = { ProviderManager, PROVIDERS, normalizeProvider, setting };
