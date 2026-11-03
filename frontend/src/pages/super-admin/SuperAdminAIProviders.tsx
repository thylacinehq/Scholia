import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { superAdminApi } from '../../services/api';

interface Provider {
  id: string;
  name: string;
  provider_format: 'openai' | 'google' | 'anthropic';
  model_id: string;
  api_key?: string;
  base_url?: string;
  chat_priority: number;
  template_priority: number;
  voice_priority: number;
  is_active: boolean;
  last_latency_ms?: number;
  last_pinged_at?: string;
}

const FORMAT_LABELS: Record<string, { label: string; color: string; emoji: string }> = {
  openai:    { label: 'openai',    color: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20', emoji: '🤖' },
  google:    { label: 'google',    color: 'bg-blue-500/15 text-blue-400 border-blue-500/20',          emoji: '✦' },
  anthropic: { label: 'anthropic', color: 'bg-amber-500/15 text-amber-400 border-amber-500/20',       emoji: '🧠' },
};

const PROVIDER_PRESETS = [
  { name: 'OpenAI', format: 'openai', model: 'gpt-4o-mini', emoji: '🤖' },
  { name: 'Google Gemini', format: 'google', model: 'gemini-2.5-flash-lite', emoji: '✦' },
  { name: 'Anthropic Claude', format: 'anthropic', model: 'claude-sonnet-4-6', emoji: '🧠' },
  { name: 'Groq', format: 'openai', model: 'llama-3.3-70b-versatile', emoji: '⚡' },
  { name: 'Mistral', format: 'openai', model: 'mistral-small-latest', emoji: '🌊' },
];

const emptyForm = {
  name: '', provider_format: 'openai', model_id: '', api_key: '', base_url: '',
  chat_priority: 1, template_priority: 1, voice_priority: 1,
};

export default function SuperAdminAIProviders() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [pinging, setPinging] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);

  const load = () => {
    superAdminApi.get('/ai-providers')
      .then(res => setProviders(res.data.data || []))
      .catch(console.error);
  };

  useEffect(() => { load(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.model_id) { toast.error('Name and model ID are required'); return; }
    setSaving(true);
    try {
      await superAdminApi.post('/ai-providers', form);
      toast.success('AI provider added');
      setShowAdd(false);
      setForm(emptyForm);
      load();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to add provider');
    } finally {
      setSaving(false);
    }
  };

  const handlePing = async (id: string, name: string) => {
    setPinging(id);
    try {
      const res = await superAdminApi.post(`/ai-providers/${id}/ping`);
      const { status, latency_ms } = res.data.data;
      if (status === 'active') toast.success(`${name}: ${latency_ms}ms`);
      else toast.error(`${name}: unreachable`);
      load();
    } catch {
      toast.error('Ping failed');
    } finally {
      setPinging(null);
    }
  };

  const handlePingAll = async () => {
    setPinging('all');
    try {
      const res = await superAdminApi.post('/ai-providers/ping-all');
      const results = res.data.data as { name: string; status: string; latency_ms: number }[];
      const active = results.filter(r => r.status === 'active').length;
      toast.success(`${active}/${results.length} providers active`);
      load();
    } catch {
      toast.error('Ping all failed');
    } finally {
      setPinging(null);
    }
  };

  const handleToggle = async (p: Provider) => {
    try {
      await superAdminApi.patch(`/ai-providers/${p.id}`, { is_active: !p.is_active });
      load();
    } catch {
      toast.error('Update failed');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Remove ${name}?`)) return;
    try {
      await superAdminApi.delete(`/ai-providers/${id}`);
      toast.success('Provider removed');
      load();
    } catch { toast.error('Delete failed'); }
  };

  const applyPreset = (preset: typeof PROVIDER_PRESETS[0]) => {
    setForm(f => ({ ...f, name: preset.name, provider_format: preset.format, model_id: preset.model }));
  };

  return (
    <div className="p-8 max-w-7xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-black text-dark-900 dark:text-white">AI Providers</h1>
          <p className="text-dark-500 text-sm mt-0.5">Manage AI model providers for notifications, summaries and search</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={handlePingAll} disabled={pinging === 'all'} className="btn-secondary text-sm px-4 py-2">
            {pinging === 'all' ? '⏳ Pinging...' : '⚡ Ping All'}
          </button>
          <button onClick={() => setShowAdd(true)} className="btn-primary text-sm px-4 py-2">
            + Add Provider
          </button>
        </div>
      </div>

      {/* Providers Table */}
      <div className="bg-white dark:bg-dark-900 border border-dark-200 dark:border-dark-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-dark-200 dark:border-dark-800 grid grid-cols-12 text-xs font-bold text-dark-500 uppercase tracking-wider">
          <div className="col-span-3">Provider</div>
          <div className="col-span-1">Format</div>
          <div className="col-span-3">Model</div>
          <div className="col-span-1 text-center">Chat P</div>
          <div className="col-span-1 text-center">Tmpl P</div>
          <div className="col-span-1 text-center">Status</div>
          <div className="col-span-1 text-center">Latency</div>
          <div className="col-span-1 text-center">Actions</div>
        </div>
        {providers.length === 0 ? (
          <div className="text-center py-16 text-dark-500">
            <div className="text-4xl mb-3">⚡</div>
            <p className="font-medium">No AI providers registered yet</p>
            <p className="text-sm mt-1">Add your first AI provider to get started</p>
          </div>
        ) : providers.map((p, idx) => {
          const fmt = FORMAT_LABELS[p.provider_format];
          return (
            <div key={p.id} className={`px-5 py-4 grid grid-cols-12 items-center gap-2 border-b border-dark-100 dark:border-dark-800/50 hover:bg-dark-50 dark:hover:bg-dark-800/30 transition-colors ${!p.is_active ? 'opacity-50' : ''}`}>
              <div className="col-span-3 flex items-center gap-2.5 font-semibold text-dark-900 dark:text-dark-100 text-sm">
                <span className="text-lg">{fmt?.emoji}</span>
                {p.name}
              </div>
              <div className="col-span-1">
                <span className={`badge text-xs border ${fmt?.color}`}>{fmt?.label}</span>
              </div>
              <div className="col-span-3 font-mono text-xs text-dark-600 dark:text-dark-400 truncate">{p.model_id}</div>
              <div className="col-span-1 text-center">
                <span className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-dark-200 dark:border-dark-700 text-sm font-bold text-dark-600 dark:text-dark-400">
                  {p.chat_priority}
                </span>
              </div>
              <div className="col-span-1 text-center">
                <span className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-dark-200 dark:border-dark-700 text-sm font-bold text-dark-600 dark:text-dark-400">
                  {p.template_priority}
                </span>
              </div>
              <div className="col-span-1 text-center">
                <span className={`badge text-xs ${p.is_active ? 'badge-green' : 'badge-gray'}`}>
                  {p.is_active ? 'Active' : 'Off'}
                </span>
              </div>
              <div className="col-span-1 text-center text-xs text-dark-500">
                {p.last_latency_ms ? `${p.last_latency_ms}ms` : '—'}
              </div>
              <div className="col-span-1 flex items-center justify-center gap-1">
                <button onClick={() => handlePing(p.id, p.name)} disabled={pinging === p.id}
                  className="btn-ghost p-1.5 text-xs" title="Ping">
                  {pinging === p.id ? '⏳' : '▶'}
                </button>
                <button onClick={() => handleToggle(p)} className="btn-ghost p-1.5 text-xs" title="Toggle">
                  {p.is_active ? '⏸' : '▶'}
                </button>
                <button onClick={() => handleDelete(p.id, p.name)} className="btn-ghost p-1.5 text-xs text-red-400 hover:text-red-300" title="Remove">
                  ✕
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Provider Modal */}
      <AnimatePresence>
        {showAdd && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40" onClick={() => setShowAdd(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-6">
              <div className="bg-white dark:bg-dark-950 border border-dark-200 dark:border-dark-800 rounded-2xl w-full max-w-lg shadow-2xl">
                <div className="p-6 border-b border-dark-200 dark:border-dark-800 flex items-center justify-between">
                  <h2 className="text-lg font-black text-dark-900 dark:text-white">Add AI Provider</h2>
                  <button onClick={() => setShowAdd(false)} className="btn-ghost p-2 text-dark-500">✕</button>
                </div>

                <form onSubmit={handleAdd} className="p-6 space-y-4">
                  {/* Quick presets */}
                  <div>
                    <label className="input-label">Quick Presets</label>
                    <div className="flex flex-wrap gap-2">
                      {PROVIDER_PRESETS.map(preset => (
                        <button key={preset.name} type="button" onClick={() => applyPreset(preset)}
                          className="text-xs px-3 py-1.5 rounded-full border border-dark-700 bg-dark-800 hover:border-pulse-500 hover:text-pulse-400 transition-all">
                          {preset.emoji} {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="input-label">Provider Name *</label>
                    <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                      placeholder="e.g. OpenAI GPT-4o" className="input-field" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="input-label">Format *</label>
                      <select value={form.provider_format}
                        onChange={e => setForm(f => ({ ...f, provider_format: e.target.value }))}
                        className="input-field">
                        <option value="openai">OpenAI Compatible</option>
                        <option value="google">Google (Gemini)</option>
                        <option value="anthropic">Anthropic</option>
                      </select>
                    </div>
                    <div>
                      <label className="input-label">Model ID *</label>
                      <input value={form.model_id} onChange={e => setForm(f => ({ ...f, model_id: e.target.value }))}
                        placeholder="gpt-4o-mini" className="input-field font-mono" />
                    </div>
                  </div>
                  <div>
                    <label className="input-label">API Key</label>
                    <div className="relative">
                      <input type={showKey ? 'text' : 'password'} value={form.api_key}
                        onChange={e => setForm(f => ({ ...f, api_key: e.target.value }))}
                        placeholder="sk-..." className="input-field pr-10 font-mono" />
                      <button type="button" onClick={() => setShowKey(!showKey)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500">👁️</button>
                    </div>
                  </div>
                  <div>
                    <label className="input-label">Base URL (optional — leave blank for defaults)</label>
                    <input value={form.base_url} onChange={e => setForm(f => ({ ...f, base_url: e.target.value }))}
                      placeholder="https://api.openai.com/v1" className="input-field" />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { key: 'chat_priority', label: 'Chat Priority' },
                      { key: 'template_priority', label: 'Template Priority' },
                      { key: 'voice_priority', label: 'Voice Priority' },
                    ].map(f => (
                      <div key={f.key}>
                        <label className="input-label">{f.label}</label>
                        <input type="number" min={1} max={99}
                          value={(form as Record<string, unknown>)[f.key] as number}
                          onChange={e => setForm(prev => ({ ...prev, [f.key]: parseInt(e.target.value) }))}
                          className="input-field" />
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary flex-1">Cancel</button>
                    <button type="submit" disabled={saving} className="btn-primary flex-1">
                      {saving ? 'Adding...' : 'Add Provider'}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
