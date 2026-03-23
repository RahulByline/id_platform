import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

const GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-pro',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-1.5-flash-8b',
  'gemini-2.0-flash',
];

const OLLAMA_MODELS = ['llama2', 'llama3', 'mistral', 'codellama', 'phi', 'gemma'];

const PROVIDERS = [
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'ollama', label: 'Ollama / Custom API' },
];

export default function AIManagementPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [settings, setSettings] = useState({
    provider: 'gemini',
    model: 'gemini-1.5-flash',
    apiKey: '',
    apiKeyMasked: null,
    hasApiKey: false,
    apiUrl: '',
    systemPrompt: '',
    includeInstructions: '',
    excludeInstructions: '',
  });

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await api.get('/ai-settings');
        setSettings({
          provider: data.provider || 'gemini',
          model: data.model || 'gemini-1.5-flash',
          apiKey: '',
          apiKeyMasked: data.apiKeyMasked,
          hasApiKey: data.hasApiKey,
          apiUrl: data.apiUrl || '',
          systemPrompt: data.systemPrompt || '',
          includeInstructions: data.includeInstructions || '',
          excludeInstructions: data.excludeInstructions || '',
        });
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to load AI settings');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const payload = {
        provider: settings.provider,
        model: settings.model,
        apiUrl: settings.apiUrl || null,
        systemPrompt: settings.systemPrompt || null,
        includeInstructions: settings.includeInstructions || null,
        excludeInstructions: settings.excludeInstructions || null,
      };
      if (settings.apiKey.trim()) {
        payload.apiKey = settings.apiKey;
      }
      await api.put('/ai-settings', payload);
      setSuccess('AI settings saved successfully.');
      setSettings((s) => ({ ...s, apiKey: '', apiKeyMasked: s.hasApiKey ? '••••••••' : null, hasApiKey: true }));
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (user?.role?.name !== 'admin') {
    return <Navigate to="/" replace />;
  }

  if (loading) {
    return (
      <div className="p-12">
        <div className="text-mist">Loading AI settings…</div>
      </div>
    );
  }

  return (
    <div>
      <div className="px-12 py-10 border-b border-cream bg-white">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Configuration
        </div>
        <h1 className="font-serif text-4xl text-ink mb-2">AI Management</h1>
        <p className="text-mist text-sm max-w-xl">
          Configure your AI provider, API key, model, and prompt instructions. Changes apply to all AI-generated content.
        </p>
      </div>
      <div className="p-12 max-w-3xl">
        {error && (
          <div className="mb-6 p-4 bg-rust/10 border border-rust/20 rounded-lg text-rust text-sm">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-6 p-4 bg-sage/10 border border-sage/20 rounded-lg text-sage text-sm">
            {success}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="bg-white border border-cream rounded-xl p-6">
            <h2 className="font-semibold text-ink mb-4">Provider & API</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate mb-1">Provider</label>
                <select
                  value={settings.provider}
                  onChange={(e) => {
                    const provider = e.target.value;
                    const models = provider === 'gemini' ? GEMINI_MODELS : OLLAMA_MODELS;
                    const model = models.includes(settings.model) ? settings.model : models[0];
                    setSettings((s) => ({ ...s, provider, model }));
                  }}
                  className="w-full px-4 py-2.5 border border-cream rounded-lg"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              {settings.provider === 'gemini' && (
                <div>
                  <label className="block text-sm font-medium text-slate mb-1">API Key</label>
                  <input
                    type="password"
                    value={settings.apiKey}
                    onChange={(e) => setSettings((s) => ({ ...s, apiKey: e.target.value }))}
                    placeholder={settings.hasApiKey ? 'Leave blank to keep current key' : 'Enter your Gemini API key'}
                    className="w-full px-4 py-2.5 border border-cream rounded-lg font-mono text-sm"
                    autoComplete="new-password"
                  />
                  {settings.hasApiKey && (
                    <p className="mt-1 text-xs text-mist">Current key: {settings.apiKeyMasked || '••••••••'}</p>
                  )}
                </div>
              )}
              {settings.provider === 'ollama' && (
                <div>
                  <label className="block text-sm font-medium text-slate mb-1">API URL</label>
                  <input
                    type="url"
                    value={settings.apiUrl}
                    onChange={(e) => setSettings((s) => ({ ...s, apiUrl: e.target.value }))}
                    placeholder="e.g. http://localhost:11434/v1/chat/completions"
                    className="w-full px-4 py-2.5 border border-cream rounded-lg"
                  />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate mb-1">Model</label>
                <select
                  value={settings.model}
                  onChange={(e) => setSettings((s) => ({ ...s, model: e.target.value }))}
                  className="w-full px-4 py-2.5 border border-cream rounded-lg"
                >
                  {(settings.provider === 'gemini' ? GEMINI_MODELS : OLLAMA_MODELS).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white border border-cream rounded-xl p-6">
            <h2 className="font-semibold text-ink mb-4">Prompt Instructions</h2>
            <p className="text-sm text-mist mb-4">
              Control what the AI should emphasize or avoid in its responses across all stages.
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate mb-1">Things to include / emphasize</label>
                <textarea
                  value={settings.includeInstructions}
                  onChange={(e) => setSettings((s) => ({ ...s, includeInstructions: e.target.value }))}
                  placeholder="e.g. Use British English spelling. Emphasize accessibility. Include practical examples."
                  rows={3}
                  className="w-full px-4 py-2.5 border border-cream rounded-lg resize-y"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate mb-1">Things to avoid / not say</label>
                <textarea
                  value={settings.excludeInstructions}
                  onChange={(e) => setSettings((s) => ({ ...s, excludeInstructions: e.target.value }))}
                  placeholder="e.g. Do not use jargon. Avoid marketing language. Do not assume prior knowledge."
                  rows={3}
                  className="w-full px-4 py-2.5 border border-cream rounded-lg resize-y"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate mb-1">Additional system prompt</label>
                <textarea
                  value={settings.systemPrompt}
                  onChange={(e) => setSettings((s) => ({ ...s, systemPrompt: e.target.value }))}
                  placeholder="Optional: Override or extend the default AI instructions..."
                  rows={4}
                  className="w-full px-4 py-2.5 border border-cream rounded-lg resize-y"
                />
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
