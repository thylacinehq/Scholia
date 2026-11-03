import { useEffect, useState } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { useProjectStore } from '../../stores/projectStore';

interface AutomationCondition {
  subject: string;
  op: 'eq' | 'neq' | 'in' | 'gt' | 'lt' | 'contains' | 'is_empty';
  value: string;
}

interface Automation {
  id: string;
  name: string;
  trigger_type: string;
  trigger_config: Record<string, unknown>;
  action_type: string;
  action_config: Record<string, unknown>;
  conditions: AutomationCondition[];
  is_enabled: boolean;
  run_count: number;
  last_run_at?: string;
  scope_board_id?: string;
}

const PM_TRIGGER_TYPES = [
  { value: 'task_created', label: 'Task Created' },
  { value: 'task_status_changed', label: 'Status Changed' },
  { value: 'task_assigned', label: 'Task Assigned' },
  { value: 'task_field_changed', label: 'Field Changed' },
  { value: 'task_moved_to_group', label: 'Moved to Group' },
  { value: 'form_submitted', label: 'Form Submitted' },
];

const CHANNEL_TRIGGER_TYPES = [
  { value: 'message_contains', label: 'Message Contains' },
  { value: 'message_in_channel', label: 'Message in Channel' },
  { value: 'user_joins_channel', label: 'User Joins Channel' },
];

const ALL_TRIGGERS = [...PM_TRIGGER_TYPES, ...CHANNEL_TRIGGER_TYPES];

const PM_ACTION_TYPES = [
  { value: 'set_status', label: 'Set Status' },
  { value: 'set_field', label: 'Set Field Value' },
  { value: 'assign_user', label: 'Assign User' },
  { value: 'unassign_user', label: 'Unassign User' },
  { value: 'move_to_group', label: 'Move to Group' },
  { value: 'create_subtask', label: 'Create Subtask' },
  { value: 'add_tag', label: 'Add Tag' },
  { value: 'remove_tag', label: 'Remove Tag' },
  { value: 'add_comment', label: 'Add Comment' },
  { value: 'send_channel_message', label: 'Send Channel Message' },
  { value: 'notify_user', label: 'Notify User' },
];

const OP_LABELS: Record<string, string> = {
  eq: '=', neq: '≠', in: 'in', gt: '>', lt: '<', contains: 'contains', is_empty: 'is empty',
};

interface Props {
  boardId: string;
  onClose: () => void;
}

export default function BoardAutomations({ boardId, onClose }: Props) {
  const { currentBoard } = useProjectStore();
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newAuto, setNewAuto] = useState<{
    name: string;
    trigger_type: string;
    action_type: string;
    conditions: AutomationCondition[];
    action_config: Record<string, unknown>;
    trigger_config: Record<string, unknown>;
  }>({
    name: '',
    trigger_type: 'task_status_changed',
    action_type: 'set_field',
    conditions: [],
    action_config: {},
    trigger_config: {},
  });
  const [saving, setSaving] = useState(false);

  const statuses = currentBoard?.statuses || [];
  const groups = currentBoard?.groups || [];
  const fields = currentBoard?.fields || [];

  useEffect(() => {
    loadAutomations();
  }, [boardId]);

  const loadAutomations = async () => {
    setLoading(true);
    try {
      const res = await api.get('/automations');
      const all: Automation[] = res.data.data || [];
      // Filter to board-scoped + global
      setAutomations(all.filter(a => !a.scope_board_id || a.scope_board_id === boardId));
    } catch {
      toast.error('Failed to load automations');
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (auto: Automation) => {
    try {
      await api.patch(`/automations/${auto.id}`, { is_enabled: !auto.is_enabled });
      setAutomations(prev => prev.map(a => a.id === auto.id ? { ...a, is_enabled: !a.is_enabled } : a));
    } catch {
      toast.error('Failed to toggle automation');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this automation?')) return;
    try {
      await api.delete(`/automations/${id}`);
      setAutomations(prev => prev.filter(a => a.id !== id));
      toast.success('Automation deleted');
    } catch {
      toast.error('Failed to delete automation');
    }
  };

  const handleCreate = async () => {
    if (!newAuto.name.trim()) return;
    setSaving(true);
    try {
      const res = await api.post('/automations', {
        name: newAuto.name.trim(),
        trigger_type: newAuto.trigger_type,
        action_type: newAuto.action_type,
        conditions: newAuto.conditions,
        action_config: newAuto.action_config,
        trigger_config: newAuto.trigger_config,
        scope_board_id: boardId,
      });
      setAutomations(prev => [res.data.data, ...prev]);
      setShowCreate(false);
      setNewAuto({
        name: '', trigger_type: 'task_status_changed', action_type: 'set_field',
        conditions: [], action_config: {}, trigger_config: {},
      });
      toast.success('Automation created');
    } catch {
      toast.error('Failed to create automation');
    } finally {
      setSaving(false);
    }
  };

  const addCondition = () => {
    setNewAuto(prev => ({
      ...prev,
      conditions: [...prev.conditions, { subject: 'status', op: 'eq', value: '' }],
    }));
  };

  const updateCondition = (idx: number, updates: Partial<AutomationCondition>) => {
    setNewAuto(prev => {
      const conds = [...prev.conditions];
      conds[idx] = { ...conds[idx], ...updates };
      return { ...prev, conditions: conds };
    });
  };

  const removeCondition = (idx: number) => {
    setNewAuto(prev => ({
      ...prev,
      conditions: prev.conditions.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="fixed inset-0 z-40 flex">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      {/* Panel */}
      <div className="relative ml-auto w-[480px] bg-dark-900 border-l border-dark-700 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-dark-700">
          <div>
            <h2 className="text-base font-semibold text-dark-100">Automations</h2>
            <p className="text-xs text-dark-500 mt-0.5">Board: {currentBoard?.name}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCreate(true)}
              className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-3 py-1.5 rounded-lg transition-colors"
            >
              + New
            </button>
            <button onClick={onClose} className="text-dark-400 hover:text-dark-200 text-xl transition-colors w-8 h-8 flex items-center justify-center rounded">
              ✕
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin w-5 h-5 border-2 border-pulse-500 border-t-transparent rounded-full" />
            </div>
          ) : automations.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <div className="text-3xl">⚡</div>
              <p className="text-dark-300 font-medium text-sm">No automations yet</p>
              <p className="text-dark-500 text-xs">Create automations to automate repetitive tasks</p>
            </div>
          ) : (
            automations.map(auto => (
              <AutomationRow
                key={auto.id}
                auto={auto}
                onToggle={() => handleToggle(auto)}
                onDelete={() => handleDelete(auto.id)}
              />
            ))
          )}
        </div>

        {/* Create form */}
        {showCreate && (
          <div className="border-t border-dark-700 p-4 space-y-3 bg-dark-800/50">
            <h3 className="text-sm font-semibold text-dark-100">New Automation</h3>

            <input
              value={newAuto.name}
              onChange={e => setNewAuto(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Automation name..."
              className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-500 focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-dark-500 mb-1 block">When (Trigger)</label>
                <select
                  value={newAuto.trigger_type}
                  onChange={e => setNewAuto(prev => ({ ...prev, trigger_type: e.target.value }))}
                  className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none focus:border-pulse-500"
                >
                  {ALL_TRIGGERS.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-dark-500 mb-1 block">Do (Action)</label>
                <select
                  value={newAuto.action_type}
                  onChange={e => setNewAuto(prev => ({ ...prev, action_type: e.target.value }))}
                  className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none focus:border-pulse-500"
                >
                  {PM_ACTION_TYPES.map(a => (
                    <option key={a.value} value={a.value}>{a.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Action config — dynamic */}
            <ActionConfigForm
              actionType={newAuto.action_type}
              actionConfig={newAuto.action_config}
              statuses={statuses}
              groups={groups}
              fields={fields}
              onChange={cfg => setNewAuto(prev => ({ ...prev, action_config: cfg }))}
            />

            {/* Conditions */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-dark-500">Conditions (ALL must match)</label>
                <button onClick={addCondition} className="text-xs text-pulse-400 hover:text-pulse-300">+ Add</button>
              </div>
              {newAuto.conditions.map((cond, idx) => (
                <div key={idx} className="flex items-center gap-1.5 mb-1.5">
                  <select
                    value={cond.subject}
                    onChange={e => updateCondition(idx, { subject: e.target.value })}
                    className="flex-1 bg-dark-800 border border-dark-700 rounded px-2 py-1 text-xs text-dark-100 focus:outline-none"
                  >
                    <option value="status">Status</option>
                    <option value="priority">Priority</option>
                    <option value="assignee">Assignee</option>
                    {fields.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                  <select
                    value={cond.op}
                    onChange={e => updateCondition(idx, { op: e.target.value as AutomationCondition['op'] })}
                    className="bg-dark-800 border border-dark-700 rounded px-2 py-1 text-xs text-dark-100 focus:outline-none"
                  >
                    {Object.entries(OP_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  {cond.op !== 'is_empty' && (
                    <input
                      value={cond.value}
                      onChange={e => updateCondition(idx, { value: e.target.value })}
                      placeholder="value"
                      className="flex-1 bg-dark-800 border border-dark-700 rounded px-2 py-1 text-xs text-dark-100 focus:outline-none"
                    />
                  )}
                  <button onClick={() => removeCondition(idx)} className="text-red-500 hover:text-red-400 text-xs w-5">✕</button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setShowCreate(false)} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
              <button
                onClick={handleCreate}
                disabled={saving || !newAuto.name.trim()}
                className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
              >
                {saving ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function AutomationRow({
  auto, onToggle, onDelete,
}: {
  auto: Automation;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const triggerLabel = ALL_TRIGGERS.find(t => t.value === auto.trigger_type)?.label || auto.trigger_type;
  const actionLabel = PM_ACTION_TYPES.find(a => a.value === auto.action_type)?.label || auto.action_type;

  return (
    <div className={`bg-dark-800 border rounded-xl p-4 transition-colors ${auto.is_enabled ? 'border-dark-700' : 'border-dark-700/50 opacity-60'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-dark-100 truncate">{auto.name}</p>
          <p className="text-xs text-dark-500 mt-0.5">
            <span className="text-pulse-400">When</span> {triggerLabel} &rarr; <span className="text-green-400">{actionLabel}</span>
          </p>
          {auto.conditions && auto.conditions.length > 0 && (
            <p className="text-[10px] text-dark-600 mt-0.5">
              {auto.conditions.length} condition{auto.conditions.length > 1 ? 's' : ''}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-xs text-dark-500">{auto.run_count} runs</span>
          <button
            onClick={onToggle}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${auto.is_enabled ? 'bg-pulse-600' : 'bg-dark-600'}`}
          >
            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${auto.is_enabled ? 'translate-x-5' : 'translate-x-1'}`} />
          </button>
          <button onClick={onDelete} className="text-dark-500 hover:text-red-400 transition-colors text-xs">🗑</button>
        </div>
      </div>
    </div>
  );
}

function ActionConfigForm({
  actionType, actionConfig, statuses, groups, fields, onChange,
}: {
  actionType: string;
  actionConfig: Record<string, unknown>;
  statuses: Array<{ id: string; name: string }>;
  groups: Array<{ id: string; name: string }>;
  fields: Array<{ id: string; name: string }>;
  onChange: (cfg: Record<string, unknown>) => void;
}) {
  const set = (key: string, value: unknown) => onChange({ ...actionConfig, [key]: value });

  switch (actionType) {
    case 'set_status':
      return (
        <div>
          <label className="text-xs text-dark-500 mb-1 block">Target Status</label>
          <select value={String(actionConfig.statusId || '')} onChange={e => set('statusId', e.target.value)}
            className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none">
            <option value="">-- Select status --</option>
            {statuses.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      );
    case 'set_field':
      return (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-dark-500 mb-1 block">Field</label>
            <select value={String(actionConfig.fieldId || '')} onChange={e => set('fieldId', e.target.value)}
              className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none">
              <option value="">-- Select field --</option>
              {fields.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-dark-500 mb-1 block">Value</label>
            <input value={String(actionConfig.value || '')} onChange={e => set('value', e.target.value)}
              placeholder="Value..."
              className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none" />
          </div>
        </div>
      );
    case 'move_to_group':
      return (
        <div>
          <label className="text-xs text-dark-500 mb-1 block">Target Group</label>
          <select value={String(actionConfig.groupId || '')} onChange={e => set('groupId', e.target.value)}
            className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none">
            <option value="">-- Select group --</option>
            {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
      );
    case 'send_channel_message':
      return (
        <div className="space-y-2">
          <div>
            <label className="text-xs text-dark-500 mb-1 block">Channel ID</label>
            <input value={String(actionConfig.channelId || '')} onChange={e => set('channelId', e.target.value)}
              placeholder="Channel ID..."
              className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none" />
          </div>
          <div>
            <label className="text-xs text-dark-500 mb-1 block">Message (use &#123;&#123;task.title&#125;&#125;)</label>
            <input value={String(actionConfig.contentTemplate || '')} onChange={e => set('contentTemplate', e.target.value)}
              placeholder="Message template..."
              className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none" />
          </div>
        </div>
      );
    case 'add_comment':
      return (
        <div>
          <label className="text-xs text-dark-500 mb-1 block">Comment (use &#123;&#123;task.title&#125;&#125;)</label>
          <input value={String(actionConfig.contentTemplate || '')} onChange={e => set('contentTemplate', e.target.value)}
            placeholder="Comment template..."
            className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none" />
        </div>
      );
    case 'create_subtask':
      return (
        <div>
          <label className="text-xs text-dark-500 mb-1 block">Subtask Title</label>
          <input value={String(actionConfig.titleTemplate || '')} onChange={e => set('titleTemplate', e.target.value)}
            placeholder="Subtask title (or template)..."
            className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none" />
        </div>
      );
    case 'assign_user':
    case 'unassign_user':
    case 'notify_user':
      return (
        <div>
          <label className="text-xs text-dark-500 mb-1 block">User ID (or leave blank for assignees)</label>
          <input value={String(actionConfig.userId || '')} onChange={e => set('userId', e.target.value)}
            placeholder="User ID or leave blank..."
            className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none" />
        </div>
      );
    default:
      return null;
  }
}
