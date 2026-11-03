import { useState, useEffect } from 'react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import api from '../../services/api';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';

interface Webhook {
  id: string;
  name: string;
  url: string;
  events: string[];
  is_active: boolean;
  last_triggered_at: string | null;
  failure_count: number;
  created_at: string;
  created_by_name?: string;
}

interface BotToken {
  id: string;
  name: string;
  token?: string;
  token_preview?: string;
  scopes: string[];
  is_active: boolean;
  last_used_at: string | null;
  created_at: string;
  created_by_name?: string;
}

interface Delivery {
  id: string;
  event: string;
  response_status: number | null;
  duration_ms: number;
  success: boolean;
  delivered_at: string;
}

const ALL_EVENTS = [
  'message.created', 'message.updated', 'message.deleted',
  'channel.created', 'channel.updated',
  'member.joined', 'member.left',
  'reaction.added', 'reaction.removed',
  'file.uploaded',
];

export default function WebhooksPage() {
  const { workspace: currentWorkspace } = useWorkspaceStore();
  const [tab, setTab] = useState<'webhooks' | 'bots'>('webhooks');
  const [webhooks, setWebhooks] = useState<Webhook[]>([]);
  const [bots, setBots] = useState<BotToken[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreateWebhook, setShowCreateWebhook] = useState(false);
  const [showCreateBot, setShowCreateBot] = useState(false);
  const [selectedWebhook, setSelectedWebhook] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [newToken, setNewToken] = useState<string | null>(null);

  const wsId = currentWorkspace?.id;

  useEffect(() => {
    if (!wsId) return;
    loadData();
  }, [wsId, tab]);

  async function loadData() {
    if (!wsId) return;
    setLoading(true);
    try {
      if (tab === 'webhooks') {
        const r = await api.get(`/webhooks?workspace_id=${wsId}`);
        setWebhooks(r.data.data || []);
      } else {
        const r = await api.get(`/webhooks/bots?workspace_id=${wsId}`);
        setBots(r.data.data || []);
      }
    } catch {
      toast.error('Failed to load');
    } finally {
      setLoading(false);
    }
  }

  async function loadDeliveries(webhookId: string) {
    setSelectedWebhook(webhookId);
    const r = await api.get(`/webhooks/${webhookId}/deliveries?workspace_id=${wsId}`);
    setDeliveries(r.data.data || []);
  }

  async function testWebhook(id: string) {
    try {
      await api.post(`/webhooks/${id}/test`, { workspace_id: wsId });
      toast.success('Test ping sent');
      setTimeout(() => loadDeliveries(id), 1500);
    } catch {
      toast.error('Test failed');
    }
  }

  async function toggleWebhook(id: string, current: boolean) {
    await api.patch(`/webhooks/${id}`, { workspace_id: wsId, is_active: !current });
    loadData();
  }

  async function deleteWebhook(id: string) {
    if (!confirm('Delete this webhook?')) return;
    await api.delete(`/webhooks/${id}?workspace_id=${wsId}`);
    toast.success('Webhook deleted');
    loadData();
  }

  async function deleteBot(id: string) {
    if (!confirm('Revoke this bot token? This cannot be undone.')) return;
    await api.delete(`/webhooks/bots/${id}?workspace_id=${wsId}`);
    toast.success('Token revoked');
    loadData();
  }

  return (
    <div className="flex-1 overflow-auto bg-dark-950 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-xl font-bold text-white">Integrations</h1>
          <p className="text-sm text-dark-400 mt-1">Webhooks and bot tokens for {currentWorkspace?.name}</p>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-dark-800 rounded-lg w-fit">
          {(['webhooks', 'bots'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${
                tab === t ? 'bg-dark-600 text-white' : 'text-dark-400 hover:text-dark-200'
              }`}
            >
              {t === 'webhooks' ? 'Outgoing Webhooks' : 'Bot Tokens'}
            </button>
          ))}
        </div>

        {/* Webhooks tab */}
        {tab === 'webhooks' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-dark-400">
                Receive real-time event notifications from Pulse in your application.
              </p>
              <button
                onClick={() => setShowCreateWebhook(true)}
                className="btn-primary text-sm px-3 py-1.5"
              >
                + New Webhook
              </button>
            </div>

            {loading ? (
              <div className="text-dark-500 text-sm">Loading...</div>
            ) : webhooks.length === 0 ? (
              <div className="text-center py-12 text-dark-500">
                <div className="text-4xl mb-3">🔗</div>
                <p>No webhooks yet. Create one to start receiving events.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {webhooks.map(wh => (
                  <div key={wh.id} className="bg-dark-900 border border-dark-700 rounded-xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white text-sm">{wh.name}</span>
                          <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
                            wh.is_active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-dark-700 text-dark-400'
                          }`}>
                            {wh.is_active ? 'Active' : 'Inactive'}
                          </span>
                          {wh.failure_count > 0 && (
                            <span className="text-xs px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-400 font-medium">
                              {wh.failure_count} failures
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-dark-400 font-mono mt-0.5 truncate">{wh.url}</p>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {wh.events.map(e => (
                            <span key={e} className="text-[10px] px-1.5 py-0.5 bg-dark-800 text-dark-300 rounded font-mono">
                              {e}
                            </span>
                          ))}
                          {wh.events.length === 0 && (
                            <span className="text-xs text-dark-500">No events selected</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={() => loadDeliveries(wh.id)}
                          className="text-xs px-2.5 py-1 bg-dark-800 hover:bg-dark-700 text-dark-300 rounded-lg transition-colors"
                        >
                          History
                        </button>
                        <button
                          onClick={() => testWebhook(wh.id)}
                          className="text-xs px-2.5 py-1 bg-dark-800 hover:bg-dark-700 text-dark-300 rounded-lg transition-colors"
                        >
                          Test
                        </button>
                        <button
                          onClick={() => toggleWebhook(wh.id, wh.is_active)}
                          className="text-xs px-2.5 py-1 bg-dark-800 hover:bg-dark-700 text-dark-300 rounded-lg transition-colors"
                        >
                          {wh.is_active ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          onClick={() => deleteWebhook(wh.id)}
                          className="text-xs px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {/* Delivery history panel */}
                    <AnimatePresence>
                      {selectedWebhook === wh.id && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="border-t border-dark-700 pt-3 space-y-1.5">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-semibold text-dark-300 uppercase tracking-wider">Recent Deliveries</span>
                              <button onClick={() => setSelectedWebhook(null)} className="text-xs text-dark-500 hover:text-dark-300">
                                Close
                              </button>
                            </div>
                            {deliveries.length === 0 ? (
                              <p className="text-xs text-dark-500">No deliveries yet</p>
                            ) : (
                              deliveries.slice(0, 10).map(d => (
                                <div key={d.id} className="flex items-center gap-3 text-xs py-1 border-b border-dark-800">
                                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${d.success ? 'bg-emerald-400' : 'bg-red-400'}`} />
                                  <span className="text-dark-300 font-mono">{d.event}</span>
                                  <span className={`px-1.5 py-0.5 rounded font-mono ${d.success ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                                    {d.response_status ?? 'ERR'}
                                  </span>
                                  <span className="text-dark-500">{d.duration_ms}ms</span>
                                  <span className="text-dark-600 ml-auto">{new Date(d.delivered_at).toLocaleString()}</span>
                                </div>
                              ))
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Bot Tokens tab */}
        {tab === 'bots' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-dark-400">
                Bot tokens let external apps post messages to channels via the inbound webhook API.
              </p>
              <button
                onClick={() => setShowCreateBot(true)}
                className="btn-primary text-sm px-3 py-1.5"
              >
                + New Bot Token
              </button>
            </div>

            {/* Inbound URL guide */}
            <div className="bg-dark-800 rounded-xl p-4 border border-dark-700">
              <p className="text-xs font-semibold text-dark-300 uppercase tracking-wider mb-2">Inbound Webhook URL</p>
              <code className="text-xs text-pulse-300 font-mono block">
                POST {window.location.protocol}//{window.location.hostname}:9900/api/webhooks/inbound/&#123;token&#125;
              </code>
              <p className="text-xs text-dark-500 mt-2">
                Body: <span className="font-mono text-dark-300">&#123; channel_id, content, username? &#125;</span>
              </p>
            </div>

            {/* New token reveal */}
            <AnimatePresence>
              {newToken && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="bg-emerald-900/30 border border-emerald-500/30 rounded-xl p-4"
                >
                  <p className="text-xs text-emerald-400 font-semibold mb-2">
                    Copy this token now — it won't be shown again.
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="text-xs font-mono text-emerald-300 break-all flex-1">{newToken}</code>
                    <button
                      onClick={() => { navigator.clipboard.writeText(newToken); toast.success('Copied!'); }}
                      className="text-xs px-2 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 rounded-lg"
                    >
                      Copy
                    </button>
                    <button onClick={() => setNewToken(null)} className="text-xs text-dark-500 hover:text-dark-300">
                      Dismiss
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {loading ? (
              <div className="text-dark-500 text-sm">Loading...</div>
            ) : bots.length === 0 ? (
              <div className="text-center py-12 text-dark-500">
                <div className="text-4xl mb-3">🤖</div>
                <p>No bot tokens yet.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {bots.map(bot => (
                  <div key={bot.id} className="bg-dark-900 border border-dark-700 rounded-xl p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white text-sm">{bot.name}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
                          bot.is_active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-dark-700 text-dark-400'
                        }`}>
                          {bot.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-xs text-dark-500 font-mono mt-0.5">{bot.token_preview}</p>
                      {bot.last_used_at && (
                        <p className="text-xs text-dark-600 mt-0.5">
                          Last used {new Date(bot.last_used_at).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => deleteBot(bot.id)}
                      className="text-xs px-2.5 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Webhook Modal */}
      <AnimatePresence>
        {showCreateWebhook && (
          <CreateWebhookModal
            workspaceId={wsId!}
            onClose={() => setShowCreateWebhook(false)}
            onCreated={() => { setShowCreateWebhook(false); loadData(); }}
          />
        )}
        {showCreateBot && (
          <CreateBotModal
            workspaceId={wsId!}
            onClose={() => setShowCreateBot(false)}
            onCreated={(token) => { setShowCreateBot(false); setNewToken(token); loadData(); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function CreateWebhookModal({ workspaceId, onClose, onCreated }: {
  workspaceId: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [events, setEvents] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  function toggleEvent(e: string) {
    setEvents(prev => prev.includes(e) ? prev.filter(x => x !== e) : [...prev, e]);
  }

  async function handleSubmit() {
    if (!name.trim() || !url.trim()) return toast.error('Name and URL required');
    if (events.length === 0) return toast.error('Select at least one event');
    setSaving(true);
    try {
      await api.post('/webhooks', { workspace_id: workspaceId, name, url, secret: secret || undefined, events });
      toast.success('Webhook created');
      onCreated();
    } catch {
      toast.error('Failed to create webhook');
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 8 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95 }}
        className="bg-dark-900 border border-dark-700 rounded-2xl p-6 w-full max-w-lg space-y-4"
        onClick={e => e.stopPropagation()}
      >
        <h2 className="text-base font-bold text-white">Create Webhook</h2>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-dark-400 mb-1 block">Name</label>
            <input
              className="input-dark w-full text-sm"
              placeholder="My Webhook"
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-dark-400 mb-1 block">Payload URL</label>
            <input
              className="input-dark w-full text-sm font-mono"
              placeholder="https://example.com/webhook"
              value={url}
              onChange={e => setUrl(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-dark-400 mb-1 block">Secret (optional) — used for HMAC signature</label>
            <input
              className="input-dark w-full text-sm font-mono"
              placeholder="Signing secret"
              value={secret}
              onChange={e => setSecret(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-dark-400 mb-2 block">Events</label>
            <div className="grid grid-cols-2 gap-1.5">
              {ALL_EVENTS.map(e => (
                <label key={e} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={events.includes(e)}
                    onChange={() => toggleEvent(e)}
                    className="rounded border-dark-600 bg-dark-800 text-pulse-500 focus:ring-pulse-500"
                  />
                  <span className="text-xs font-mono text-dark-300">{e}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost flex-1 text-sm">Cancel</button>
          <button onClick={handleSubmit} disabled={saving} className="btn-primary flex-1 text-sm">
            {saving ? 'Creating...' : 'Create Webhook'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function CreateBotModal({ workspaceId, onClose, onCreated }: {
  workspaceId: string;
  onClose: () => void;
  onCreated: (token: string) => void;
}) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    if (!name.trim()) return toast.error('Name required');
    setSaving(true);
    try {
      const r = await api.post('/webhooks/bots', { workspace_id: workspaceId, name });
      onCreated(r.data.data.token);
      toast.success('Bot token created');
    } catch {
      toast.error('Failed to create bot token');
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 8 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95 }}
        className="bg-dark-900 border border-dark-700 rounded-2xl p-6 w-full max-w-sm space-y-4"
        onClick={e => e.stopPropagation()}
      >
        <h2 className="text-base font-bold text-white">Create Bot Token</h2>
        <div>
          <label className="text-xs text-dark-400 mb-1 block">Bot Name</label>
          <input
            className="input-dark w-full text-sm"
            placeholder="My Bot"
            value={name}
            onChange={e => setName(e.target.value)}
            autoFocus
          />
        </div>
        <div className="flex gap-2">
          <button onClick={onClose} className="btn-ghost flex-1 text-sm">Cancel</button>
          <button onClick={handleSubmit} disabled={saving} className="btn-primary flex-1 text-sm">
            {saving ? 'Creating...' : 'Create'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
