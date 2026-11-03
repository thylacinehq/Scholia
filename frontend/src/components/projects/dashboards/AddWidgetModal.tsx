import { useState } from 'react';
import { useDashboardStore } from '../../../stores/dashboardStore';
import { useProjectStore } from '../../../stores/projectStore';
import { useWorkspaceStore } from '../../../stores/workspaceStore';
import toast from 'react-hot-toast';

const WIDGET_TYPES = [
  { type: 'task_counter', label: 'Task Counter', icon: '#', desc: 'Total task count' },
  { type: 'status_chart', label: 'Status Chart', icon: '≡', desc: 'Tasks grouped by status' },
  { type: 'assignee_chart', label: 'Assignee Chart', icon: '👤', desc: 'Tasks per assignee' },
  { type: 'priority_chart', label: 'Priority Chart', icon: '!', desc: 'Tasks by priority' },
  { type: 'burndown', label: 'Burndown', icon: '↘', desc: 'Sprint burndown chart' },
  { type: 'velocity', label: 'Velocity', icon: '⚡', desc: 'Sprint velocity history' },
  { type: 'time_logged', label: 'Time Logged', icon: '⏱', desc: 'Time tracking over days' },
  { type: 'overdue_list', label: 'Overdue Tasks', icon: '⚠', desc: 'Tasks past due date' },
  { type: 'recent_activity', label: 'Recent Activity', icon: '📋', desc: 'Latest task activity' },
  { type: 'goal_progress', label: 'Goal Progress', icon: '🎯', desc: 'Goal and target progress' },
  { type: 'completion_trend', label: 'Completion Trend', icon: '📈', desc: 'Daily completed tasks (30d)' },
];

interface Props {
  dashboardId: string;
  onClose: () => void;
}

export default function AddWidgetModal({ dashboardId, onClose }: Props) {
  const [step, setStep] = useState<'pick' | 'config'>('pick');
  const [selectedType, setSelectedType] = useState('');
  const [title, setTitle] = useState('');
  const [boardId, setBoardId] = useState('');
  const [goalId, setGoalId] = useState('');
  const [saving, setSaving] = useState(false);
  const { addWidget } = useDashboardStore();
  const { spaces } = useProjectStore();
  const { workspace } = useWorkspaceStore();

  const allBoards = spaces.flatMap(s => s.boards || []);

  const handlePickType = (type: string) => {
    setSelectedType(type);
    const wt = WIDGET_TYPES.find(t => t.type === type);
    setTitle(wt?.label || type);
    setStep('config');
  };

  const handleSave = async () => {
    if (!title.trim()) { toast.error('Title is required'); return; }
    setSaving(true);
    try {
      const config: Record<string, unknown> = {};
      if (boardId) config.boardId = boardId;
      if (goalId) config.goalId = goalId;
      await addWidget(dashboardId, { widget_type: selectedType, title: title.trim(), config });
      toast.success('Widget added');
      onClose();
    } catch {
      toast.error('Failed to add widget');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="absolute inset-0 bg-black/60" />
      <div className="relative w-full max-w-2xl bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-dark-700">
          <h2 className="text-sm font-semibold text-dark-100">
            {step === 'pick' ? 'Add Widget' : `Configure: ${WIDGET_TYPES.find(t => t.type === selectedType)?.label}`}
          </h2>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-200 text-lg">✕</button>
        </div>

        {step === 'pick' ? (
          <div className="p-5 grid grid-cols-3 gap-3 max-h-[60vh] overflow-y-auto">
            {WIDGET_TYPES.map(wt => (
              <button
                key={wt.type}
                onClick={() => handlePickType(wt.type)}
                className="flex flex-col items-start gap-1.5 p-3 bg-dark-800 hover:bg-dark-700 border border-dark-700 hover:border-pulse-500/50 rounded-xl transition-all text-left"
              >
                <span className="text-xl">{wt.icon}</span>
                <span className="text-sm font-medium text-dark-200">{wt.label}</span>
                <span className="text-xs text-dark-500">{wt.desc}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-dark-500 uppercase tracking-wider mb-1.5">Widget Title</label>
              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 focus:outline-none"
              />
            </div>

            {['task_counter','status_chart','assignee_chart','priority_chart','burndown','velocity','time_logged','overdue_list','recent_activity','completion_trend'].includes(selectedType) && (
              <div>
                <label className="block text-xs font-medium text-dark-500 uppercase tracking-wider mb-1.5">Board (optional)</label>
                <select
                  value={boardId}
                  onChange={e => setBoardId(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-200 focus:outline-none"
                >
                  <option value="">All boards</option>
                  {allBoards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
            )}

            {selectedType === 'goal_progress' && (
              <div>
                <label className="block text-xs font-medium text-dark-500 uppercase tracking-wider mb-1.5">Goal ID</label>
                <input
                  value={goalId}
                  onChange={e => setGoalId(e.target.value)}
                  placeholder="Enter goal ID..."
                  className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 focus:outline-none"
                />
                <p className="text-xs text-dark-600 mt-1">Open a goal and copy its ID from the URL</p>
              </div>
            )}

            <div className="flex justify-between gap-2 pt-2">
              <button onClick={() => setStep('pick')} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Back</button>
              <div className="flex gap-2">
                <button onClick={onClose} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                >
                  {saving ? 'Adding...' : 'Add Widget'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
