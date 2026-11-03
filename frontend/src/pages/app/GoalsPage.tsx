import { useEffect, useState } from 'react';
import { useGoalStore, Goal, GoalTarget } from '../../stores/goalStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useProjectStore } from '../../stores/projectStore';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const STATUS_LABELS: Record<string, string> = {
  on_track: 'On Track',
  at_risk: 'At Risk',
  off_track: 'Off Track',
  completed: 'Completed',
};

const STATUS_COLORS: Record<string, string> = {
  on_track: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  at_risk: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  off_track: 'bg-red-500/20 text-red-400 border-red-500/30',
  completed: 'bg-pulse-500/20 text-pulse-400 border-pulse-500/30',
};

function ProgressBar({ value, color = 'bg-pulse-500' }: { value: number; color?: string }) {
  return (
    <div className="w-full bg-dark-700 rounded-full h-1.5">
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

function TargetRow({ target, goalId, onUpdate, onDelete }: {
  target: GoalTarget;
  goalId: string;
  onUpdate: (targetId: string, data: Partial<GoalTarget>) => void;
  onDelete: (targetId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(String(target.current_value));
  const pct = target.target_value > 0 ? Math.min(100, (target.current_value / target.target_value) * 100) : 0;

  const handleSave = () => {
    onUpdate(target.id, { current_value: Number(val) });
    setEditing(false);
  };

  return (
    <div className="py-2 px-3 bg-dark-900 rounded-lg space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-dark-200">{target.title}</span>
        <div className="flex items-center gap-2">
          {target.target_type === 'task_completion' ? (
            <span className="text-[10px] bg-dark-700 text-dark-400 px-1.5 py-0.5 rounded">Auto</span>
          ) : editing ? (
            <div className="flex items-center gap-1">
              <input
                autoFocus
                type="number"
                value={val}
                onChange={e => setVal(e.target.value)}
                onBlur={handleSave}
                onKeyDown={e => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') setEditing(false); }}
                className="w-16 bg-dark-800 border border-pulse-500 rounded px-1.5 py-0.5 text-xs text-dark-100 focus:outline-none"
              />
              <span className="text-xs text-dark-500">/ {target.target_value} {target.unit || ''}</span>
            </div>
          ) : (
            <button
              onClick={() => { setEditing(true); setVal(String(target.current_value)); }}
              className="text-xs text-dark-300 hover:text-dark-100 transition-colors"
            >
              {target.current_value} / {target.target_value} {target.unit || ''}
            </button>
          )}
          <button
            onClick={() => onDelete(target.id)}
            className="text-dark-600 hover:text-red-400 text-xs transition-colors"
          >
            ✕
          </button>
        </div>
      </div>
      <ProgressBar value={pct} />
    </div>
  );
}

function GoalCard({ goal }: { goal: Goal }) {
  const [expanded, setExpanded] = useState(false);
  const [showAddTarget, setShowAddTarget] = useState(false);
  const [targetTitle, setTargetTitle] = useState('');
  const [targetValue, setTargetValue] = useState('');
  const [targetType, setTargetType] = useState<'number' | 'percentage' | 'task_completion'>('number');
  const { updateGoal, deleteGoal, addTarget, updateTarget, deleteTarget } = useGoalStore();
  const { spaces } = useProjectStore();
  const allBoards = spaces.flatMap(s => s.boards || []);
  const [boardId, setBoardId] = useState('');

  const progress = goal.progress ?? goal.overall_progress ?? 0;

  const handleAddTarget = async () => {
    if (!targetTitle.trim() || !targetValue) return;
    try {
      await addTarget(goal.id, {
        title: targetTitle.trim(),
        target_type: targetType,
        target_value: Number(targetValue),
        start_value: 0,
        current_value: 0,
        board_id: boardId || undefined,
        status_category: targetType === 'task_completion' ? 'done' : undefined,
      });
      setTargetTitle('');
      setTargetValue('');
      setShowAddTarget(false);
      toast.success('Target added');
    } catch {
      toast.error('Failed to add target');
    }
  };

  const handleStatusChange = async (status: string) => {
    try { await updateGoal(goal.id, { status: status as Goal['status'] }); } catch { toast.error('Failed to update'); }
  };

  return (
    <div className="bg-dark-800 border border-dark-700 rounded-xl overflow-hidden">
      {/* Goal header */}
      <div
        className="p-4 cursor-pointer hover:bg-dark-750 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-dark-100 truncate">{goal.title}</h3>
            {goal.description && <p className="text-xs text-dark-500 mt-0.5 truncate">{goal.description}</p>}
          </div>
          <select
            value={goal.status}
            onChange={e => { e.stopPropagation(); handleStatusChange(e.target.value); }}
            onClick={e => e.stopPropagation()}
            className={`text-xs border rounded px-2 py-1 bg-transparent cursor-pointer focus:outline-none ${STATUS_COLORS[goal.status] || ''}`}
          >
            {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <ProgressBar value={progress} />
          </div>
          <span className="text-xs text-dark-400 shrink-0">{Math.round(progress)}%</span>
        </div>
        <div className="flex items-center justify-between mt-2">
          <div className="flex items-center gap-3 text-xs text-dark-600">
            {goal.owner_name && <span>{goal.owner_name}</span>}
            {goal.due_date && <span>Due {format(new Date(goal.due_date), 'MMM d, yyyy')}</span>}
            <span>{(goal.targets || []).length} targets</span>
          </div>
          <span className="text-xs text-dark-600">{expanded ? '▴' : '▾'}</span>
        </div>
      </div>

      {/* Expanded: targets */}
      {expanded && (
        <div className="border-t border-dark-700 p-4 space-y-2">
          {(goal.targets || []).map(t => (
            <TargetRow
              key={t.id}
              target={t}
              goalId={goal.id}
              onUpdate={(tid, data) => updateTarget(goal.id, tid, data).catch(() => toast.error('Failed to update target'))}
              onDelete={(tid) => deleteTarget(goal.id, tid).catch(() => toast.error('Failed to delete target'))}
            />
          ))}

          {showAddTarget ? (
            <div className="p-3 bg-dark-900 rounded-lg space-y-2 border border-dark-700">
              <input
                autoFocus
                value={targetTitle}
                onChange={e => setTargetTitle(e.target.value)}
                placeholder="Target title..."
                className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-2.5 py-1.5 text-xs text-dark-100 focus:outline-none"
              />
              <div className="flex gap-2">
                <select
                  value={targetType}
                  onChange={e => setTargetType(e.target.value as typeof targetType)}
                  className="bg-dark-800 border border-dark-700 rounded px-2 py-1.5 text-xs text-dark-200 focus:outline-none"
                >
                  <option value="number">Number</option>
                  <option value="percentage">Percentage</option>
                  <option value="task_completion">Task Completion</option>
                </select>
                <input
                  type="number"
                  value={targetValue}
                  onChange={e => setTargetValue(e.target.value)}
                  placeholder="Target value"
                  className="flex-1 bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded px-2 py-1.5 text-xs text-dark-100 focus:outline-none"
                />
              </div>
              {targetType === 'task_completion' && (
                <select
                  value={boardId}
                  onChange={e => setBoardId(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-700 rounded px-2 py-1.5 text-xs text-dark-200 focus:outline-none"
                >
                  <option value="">Select board...</option>
                  {allBoards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              )}
              <div className="flex gap-2">
                <button onClick={() => setShowAddTarget(false)} className="text-xs text-dark-500 hover:text-dark-300 px-2 py-1">Cancel</button>
                <button
                  onClick={handleAddTarget}
                  disabled={!targetTitle.trim() || !targetValue}
                  className="text-xs bg-pulse-600 hover:bg-pulse-500 text-white px-3 py-1 rounded-lg disabled:opacity-50 transition-colors"
                >
                  Add
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowAddTarget(true)}
              className="w-full text-xs text-dark-600 hover:text-dark-400 py-1.5 border border-dashed border-dark-700 rounded-lg transition-colors"
            >
              + Add target
            </button>
          )}

          <div className="flex justify-end pt-1">
            <button
              onClick={() => deleteGoal(goal.id).catch(() => toast.error('Failed to delete goal'))}
              className="text-xs text-dark-600 hover:text-red-400 transition-colors"
            >
              Delete goal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GoalsPage() {
  const { goals, loading, fetchGoals, createGoal } = useGoalStore();
  const { workspace } = useWorkspaceStore();
  const [showNewGoal, setShowNewGoal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (workspace?.id) fetchGoals(workspace.id);
  }, [workspace?.id]);

  const handleCreateGoal = async () => {
    if (!newTitle.trim() || !workspace?.id) return;
    setCreating(true);
    try {
      await createGoal({ title: newTitle.trim(), workspace_id: workspace.id });
      setNewTitle('');
      setShowNewGoal(false);
      toast.success('Goal created');
    } catch {
      toast.error('Failed to create goal');
    } finally {
      setCreating(false);
    }
  };

  const statusGroups: Record<string, Goal[]> = {
    on_track: [],
    at_risk: [],
    off_track: [],
    completed: [],
  };
  goals.forEach(g => { (statusGroups[g.status] || statusGroups.on_track).push(g); });

  return (
    <div className="flex flex-col h-full bg-dark-900 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-dark-700 flex-shrink-0">
        <div>
          <h1 className="text-lg font-semibold text-dark-100">Goals</h1>
          <p className="text-xs text-dark-500 mt-0.5">Track your team's objectives</p>
        </div>
        <button
          onClick={() => setShowNewGoal(!showNewGoal)}
          className="flex items-center gap-1.5 px-4 py-2 bg-pulse-600 hover:bg-pulse-500 text-white text-sm rounded-lg transition-colors"
        >
          + New Goal
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* New goal form */}
        {showNewGoal && (
          <div className="mb-6 p-4 bg-dark-800 border border-dark-700 rounded-xl space-y-3">
            <h3 className="text-sm font-medium text-dark-200">New Goal</h3>
            <input
              autoFocus
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCreateGoal(); if (e.key === 'Escape') setShowNewGoal(false); }}
              placeholder="Goal title..."
              className="w-full bg-dark-900 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowNewGoal(false)} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
              <button
                onClick={handleCreateGoal}
                disabled={creating || !newTitle.trim()}
                className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Goal'}
              </button>
            </div>
          </div>
        )}

        {loading && goals.length === 0 ? (
          <div className="space-y-3">
            {[0, 1, 2].map(i => <div key={i} className="h-24 bg-dark-800 rounded-xl animate-pulse" />)}
          </div>
        ) : goals.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-center">
            <div className="text-4xl mb-3">🎯</div>
            <p className="text-dark-400 text-sm mb-2">No goals yet</p>
            <p className="text-dark-600 text-xs">Create goals to track your team's progress</p>
          </div>
        ) : (
          <div className="space-y-6">
            {(['on_track', 'at_risk', 'off_track', 'completed'] as const).map(status => {
              const group = statusGroups[status];
              if (!group.length) return null;
              return (
                <div key={status}>
                  <div className="flex items-center gap-2 mb-3">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded border ${STATUS_COLORS[status]}`}>
                      {STATUS_LABELS[status]}
                    </span>
                    <span className="text-xs text-dark-600">{group.length}</span>
                  </div>
                  <div className="space-y-3">
                    {group.map(g => <GoalCard key={g.id} goal={g} />)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
