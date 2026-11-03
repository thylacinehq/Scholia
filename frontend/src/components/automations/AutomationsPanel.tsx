import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { useChannelStore } from '../../stores/channelStore';
import toast from 'react-hot-toast';

interface Automation {
  id: string;
  name: string;
  trigger_type: string;
  trigger_config: Record<string, string>;
  action_type: string;
  action_config: Record<string, string>;
  enabled: boolean;
  created_at: string;
}

const TRIGGER_TYPES = [
  { value: 'message_contains', label: 'Message contains keyword' },
  { value: 'message_in_channel', label: 'Message in channel' },
  { value: 'user_joins_channel', label: 'User joins channel' },
  { value: 'reaction_added', label: 'Reaction added' },
];

const ACTION_TYPES = [
  { value: 'send_message', label: 'Send message to channel' },
  { value: 'notify_channel', label: 'Notify channel' },
  { value: 'create_task', label: 'Create task' },
];

function getTriggerDescription(automation: Automation): string {
  switch (automation.trigger_type) {
    case 'message_contains':
      return `Message contains "${automation.trigger_config?.keyword || '...'}"`;
    case 'message_in_channel':
      return `Message posted in channel`;
    case 'user_joins_channel':
      return `User joins channel`;
    case 'reaction_added':
      return `Reaction added to message`;
    default:
      return automation.trigger_type;
  }
}

function getActionDescription(automation: Automation): string {
  switch (automation.action_type) {
    case 'send_message':
      return `Send message to channel`;
    case 'notify_channel':
      return `Notify channel`;
    case 'create_task':
      return `Create task: ${automation.action_config?.title || '...'}`;
    default:
      return automation.action_type;
  }
}

export default function AutomationsPanel() {
  const { channels } = useChannelStore();
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [formName, setFormName] = useState('');
  const [formTriggerType, setFormTriggerType] = useState('message_contains');
  const [formTriggerKeyword, setFormTriggerKeyword] = useState('');
  const [formTriggerChannel, setFormTriggerChannel] = useState('');
  const [formActionType, setFormActionType] = useState('send_message');
  const [formActionChannel, setFormActionChannel] = useState('');
  const [formActionMessage, setFormActionMessage] = useState('');
  const [formActionTaskTitle, setFormActionTaskTitle] = useState('');
  const [formEnabled, setFormEnabled] = useState(true);

  const loadAutomations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/automations');
      setAutomations(res.data.data || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAutomations();
  }, [loadAutomations]);

  const resetForm = () => {
    setFormName('');
    setFormTriggerType('message_contains');
    setFormTriggerKeyword('');
    setFormTriggerChannel('');
    setFormActionType('send_message');
    setFormActionChannel('');
    setFormActionMessage('');
    setFormActionTaskTitle('');
    setFormEnabled(true);
    setShowForm(false);
  };

  const saveAutomation = async () => {
    if (!formName.trim()) {
      toast.error('Name is required');
      return;
    }
    setSaving(true);
    try {
      const triggerConfig: Record<string, string> = {};
      if (formTriggerType === 'message_contains') {
        triggerConfig.keyword = formTriggerKeyword;
      }
      if (['message_in_channel', 'user_joins_channel'].includes(formTriggerType)) {
        triggerConfig.channel_id = formTriggerChannel;
      }

      const actionConfig: Record<string, string> = {};
      if (['send_message', 'notify_channel'].includes(formActionType)) {
        actionConfig.channel_id = formActionChannel;
        actionConfig.message = formActionMessage;
      }
      if (formActionType === 'create_task') {
        actionConfig.title = formActionTaskTitle;
      }

      const payload = {
        name: formName.trim(),
        trigger_type: formTriggerType,
        trigger_config: triggerConfig,
        action_type: formActionType,
        action_config: actionConfig,
        enabled: formEnabled,
      };

      const res = await api.post('/automations', payload);
      setAutomations(prev => [res.data.data, ...prev]);
      toast.success('Automation created');
      resetForm();
    } catch {
      toast.error('Failed to create automation');
    } finally {
      setSaving(false);
    }
  };

  const toggleAutomation = async (automation: Automation) => {
    const newEnabled = !automation.enabled;
    // Optimistic update
    setAutomations(prev => prev.map(a => a.id === automation.id ? { ...a, enabled: newEnabled } : a));
    try {
      await api.patch(`/automations/${automation.id}`, { enabled: newEnabled });
    } catch {
      // Revert
      setAutomations(prev => prev.map(a => a.id === automation.id ? { ...a, enabled: automation.enabled } : a));
      toast.error('Failed to update automation');
    }
  };

  const deleteAutomation = async (id: string) => {
    if (!window.confirm('Delete this automation?')) return;
    try {
      await api.delete(`/automations/${id}`);
      setAutomations(prev => prev.filter(a => a.id !== id));
      toast.success('Automation deleted');
    } catch {
      toast.error('Failed to delete automation');
    }
  };

  const nonDmChannels = channels.filter(c => c.type !== 'dm' && c.type !== 'group_dm');

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-dark-400">
            Automate actions based on triggers in your workspace.
          </p>
        </div>
        <button
          onClick={() => setShowForm(f => !f)}
          className="btn-primary text-xs px-3 py-1.5"
        >
          + New Automation
        </button>
      </div>

      {/* New automation form */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-dark-800 border border-dark-700 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-dark-200">New Automation</h3>

              <div>
                <label className="input-label">Name</label>
                <input
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="e.g. Welcome message"
                  className="input-field text-sm"
                />
              </div>

              {/* Trigger */}
              <div>
                <label className="input-label">Trigger</label>
                <select
                  value={formTriggerType}
                  onChange={e => setFormTriggerType(e.target.value)}
                  className="input-field text-sm"
                >
                  {TRIGGER_TYPES.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              {formTriggerType === 'message_contains' && (
                <div>
                  <label className="input-label">Keyword</label>
                  <input
                    value={formTriggerKeyword}
                    onChange={e => setFormTriggerKeyword(e.target.value)}
                    placeholder="e.g. help"
                    className="input-field text-sm"
                  />
                </div>
              )}

              {['message_in_channel', 'user_joins_channel'].includes(formTriggerType) && (
                <div>
                  <label className="input-label">Channel</label>
                  <select
                    value={formTriggerChannel}
                    onChange={e => setFormTriggerChannel(e.target.value)}
                    className="input-field text-sm"
                  >
                    <option value="">Select channel</option>
                    {nonDmChannels.map(c => (
                      <option key={c.id} value={c.id}>#{c.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Action */}
              <div>
                <label className="input-label">Action</label>
                <select
                  value={formActionType}
                  onChange={e => setFormActionType(e.target.value)}
                  className="input-field text-sm"
                >
                  {ACTION_TYPES.map(a => (
                    <option key={a.value} value={a.value}>{a.label}</option>
                  ))}
                </select>
              </div>

              {['send_message', 'notify_channel'].includes(formActionType) && (
                <>
                  <div>
                    <label className="input-label">Target Channel</label>
                    <select
                      value={formActionChannel}
                      onChange={e => setFormActionChannel(e.target.value)}
                      className="input-field text-sm"
                    >
                      <option value="">Select channel</option>
                      {nonDmChannels.map(c => (
                        <option key={c.id} value={c.id}>#{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="input-label">Message</label>
                    <textarea
                      value={formActionMessage}
                      onChange={e => setFormActionMessage(e.target.value)}
                      placeholder="Message to send..."
                      className="input-field text-sm resize-none"
                      rows={3}
                    />
                  </div>
                </>
              )}

              {formActionType === 'create_task' && (
                <div>
                  <label className="input-label">Task Title</label>
                  <input
                    value={formActionTaskTitle}
                    onChange={e => setFormActionTaskTitle(e.target.value)}
                    placeholder="e.g. Follow up on request"
                    className="input-field text-sm"
                  />
                </div>
              )}

              {/* Enable/disable toggle */}
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm text-dark-400">Enabled</span>
                <button
                  type="button"
                  onClick={() => setFormEnabled(!formEnabled)}
                  className={`w-9 h-5 rounded-full transition-colors relative ${formEnabled ? 'bg-pulse-500' : 'bg-dark-700'}`}
                >
                  <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${formEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
                </button>
              </label>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={saveAutomation}
                  disabled={saving}
                  className="btn-primary text-sm flex-1"
                >
                  {saving ? 'Saving...' : 'Save Automation'}
                </button>
                <button onClick={resetForm} className="btn-ghost text-sm px-4">
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Automations list */}
      {loading ? (
        <div className="text-center py-8 text-dark-600 text-sm">Loading automations...</div>
      ) : automations.length === 0 ? (
        <div className="text-center py-12 text-dark-700 text-sm">
          No automations yet. Create one to get started.
        </div>
      ) : (
        <div className="space-y-2">
          {automations.map(automation => (
            <div key={automation.id} className="bg-dark-800 border border-dark-700 rounded-xl p-4 hover:border-dark-600 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="text-sm font-semibold text-dark-200">{automation.name}</h4>
                    {!automation.enabled && (
                      <span className="text-[10px] bg-dark-700 text-dark-500 px-1.5 py-0.5 rounded-full">disabled</span>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs text-dark-500">
                      <span className="text-dark-600">When:</span> {getTriggerDescription(automation)}
                    </p>
                    <p className="text-xs text-dark-500">
                      <span className="text-dark-600">Then:</span> {getActionDescription(automation)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleAutomation(automation)}
                    className={`w-9 h-5 rounded-full transition-colors relative ${automation.enabled ? 'bg-pulse-500' : 'bg-dark-700'}`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${automation.enabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
                  </button>
                  <button
                    onClick={() => deleteAutomation(automation.id)}
                    className="p-1.5 rounded-lg text-dark-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    title="Delete"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
