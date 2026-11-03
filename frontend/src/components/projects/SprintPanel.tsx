import { useState, useEffect } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';

interface Sprint {
  id: string;
  name: string;
  goal?: string;
  start_date: string;
  end_date: string;
  status: 'planned' | 'active' | 'completed';
  completed_at?: string;
}

interface SprintReport {
  narrative: string;
  velocity: number;
  carryoverCount: number;
  highlights: string[];
}

interface Props {
  boardId: string;
  onClose: () => void;
}

export default function SprintPanel({ boardId, onClose }: Props) {
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newSprint, setNewSprint] = useState({ name: '', start_date: '', end_date: '', goal: '' });
  const [showCreate, setShowCreate] = useState(false);
  const [completing, setCompleting] = useState<string | null>(null);
  const [report, setReport] = useState<{ sprintId: string; data: SprintReport } | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  useEffect(() => { fetchSprints(); }, [boardId]);

  const fetchSprints = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/boards/${boardId}/sprints`);
      setSprints(res.data.data || []);
    } catch {
      toast.error('Failed to load sprints');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!newSprint.name || !newSprint.start_date || !newSprint.end_date) {
      toast.error('Name, start date, and end date are required');
      return;
    }
    setCreating(true);
    try {
      await api.post(`/boards/${boardId}/sprints`, newSprint);
      setNewSprint({ name: '', start_date: '', end_date: '', goal: '' });
      setShowCreate(false);
      fetchSprints();
    } catch {
      toast.error('Failed to create sprint');
    } finally {
      setCreating(false);
    }
  };

  const handleStart = async (sprintId: string) => {
    try {
      await api.post(`/sprints/${sprintId}/start`);
      toast.success('Sprint started');
      fetchSprints();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(msg || 'Failed to start sprint');
    }
  };

  const handleComplete = async (sprintId: string) => {
    setCompleting(sprintId);
    try {
      await api.post(`/sprints/${sprintId}/complete`, { moveIncompleteTo: 'backlog' });
      toast.success('Sprint completed');
      fetchSprints();
      // Auto-offer AI report
      setReport(null);
      handleGenerateReport(sprintId);
    } catch {
      toast.error('Failed to complete sprint');
    } finally {
      setCompleting(null);
    }
  };

  const handleGenerateReport = async (sprintId: string) => {
    setLoadingReport(true);
    try {
      const res = await api.post('/ai/sprint-report', { sprintId });
      setReport({ sprintId, data: res.data.data });
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status: number } };
      if (axiosErr?.response?.status === 503) {
        // AI unavailable — silent, no toast
      } else {
        toast.error('Failed to generate sprint report');
      }
    } finally {
      setLoadingReport(false);
    }
  };

  const statusBadge = (status: Sprint['status']) => {
    const map = {
      planned:   'bg-dark-700 text-dark-400',
      active:    'bg-blue-500/20 text-blue-400',
      completed: 'bg-green-500/20 text-green-400',
    };
    return map[status] || 'bg-dark-700 text-dark-400';
  };

  const activeSprint = sprints.find(s => s.status === 'active');
  const plannedSprints = sprints.filter(s => s.status === 'planned');
  const completedSprints = sprints.filter(s => s.status === 'completed').slice(0, 5);

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-[400px] bg-dark-900 border-l border-dark-700 z-50 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-dark-700 flex-shrink-0">
          <h2 className="text-sm font-semibold text-dark-100">🏃 Sprints</h2>
          <button onClick={onClose} className="text-dark-500 hover:text-dark-200 text-lg leading-none">×</button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <p className="text-sm text-dark-500 text-center py-8">Loading sprints...</p>
          ) : (
            <>
              {/* Active Sprint */}
              {activeSprint && (
                <div>
                  <p className="text-xs font-medium text-dark-500 uppercase tracking-wide mb-2">Active Sprint</p>
                  <SprintCard
                    sprint={activeSprint}
                    onComplete={() => handleComplete(activeSprint.id)}
                    completing={completing === activeSprint.id}
                    onGenerateReport={() => handleGenerateReport(activeSprint.id)}
                  />
                </div>
              )}

              {/* AI Report */}
              {(loadingReport || report) && (
                <div className="bg-dark-800 border border-dark-700 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-sm">✨</span>
                    <span className="text-xs font-medium text-dark-300">Sprint Report</span>
                    {report && <button onClick={() => setReport(null)} className="ml-auto text-xs text-dark-600 hover:text-dark-300">✕</button>}
                  </div>
                  {loadingReport ? (
                    <p className="text-xs text-dark-500">Generating report...</p>
                  ) : report && (
                    <>
                      <p className="text-xs text-dark-300 whitespace-pre-wrap mb-2">{report.data.narrative}</p>
                      <div className="flex gap-3 text-xs text-dark-400">
                        <span>⚡ Velocity: {report.data.velocity} pts</span>
                        <span>🔄 Carryover: {report.data.carryoverCount}</span>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Planned Sprints */}
              {plannedSprints.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-dark-500 uppercase tracking-wide mb-2">Planned</p>
                  <div className="space-y-2">
                    {plannedSprints.map(s => (
                      <SprintCard key={s.id} sprint={s} onStart={() => handleStart(s.id)} statusBadge={statusBadge} />
                    ))}
                  </div>
                </div>
              )}

              {!activeSprint && !plannedSprints.length && (
                <div className="text-center py-8">
                  <p className="text-3xl mb-2">🏁</p>
                  <p className="text-sm text-dark-500">No active sprints yet</p>
                  <p className="text-xs text-dark-600 mt-1">Create a sprint to get started</p>
                </div>
              )}

              {/* Completed Sprints */}
              {completedSprints.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-dark-500 uppercase tracking-wide mb-2">Recently Completed</p>
                  <div className="space-y-2">
                    {completedSprints.map(s => (
                      <SprintCard
                        key={s.id}
                        sprint={s}
                        statusBadge={statusBadge}
                        onGenerateReport={() => handleGenerateReport(s.id)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Create sprint */}
        <div className="border-t border-dark-700 p-4 flex-shrink-0">
          {showCreate ? (
            <div className="space-y-2">
              <input
                autoFocus
                type="text"
                placeholder="Sprint name..."
                value={newSprint.name}
                onChange={e => setNewSprint(p => ({ ...p, name: e.target.value }))}
                className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-1.5 text-sm text-dark-100 placeholder-dark-500 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Goal (optional)..."
                value={newSprint.goal}
                onChange={e => setNewSprint(p => ({ ...p, goal: e.target.value }))}
                className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-1.5 text-sm text-dark-100 placeholder-dark-500 focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-dark-500 mb-0.5 block">Start</label>
                  <input type="date" value={newSprint.start_date} onChange={e => setNewSprint(p => ({ ...p, start_date: e.target.value }))} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none" />
                </div>
                <div>
                  <label className="text-xs text-dark-500 mb-0.5 block">End</label>
                  <input type="date" value={newSprint.end_date} onChange={e => setNewSprint(p => ({ ...p, end_date: e.target.value }))} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowCreate(false)} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
                <button onClick={handleCreate} disabled={creating} className="text-sm bg-pulse-600 hover:bg-pulse-500 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg">
                  {creating ? 'Creating...' : 'Create'}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowCreate(true)}
              className="w-full py-2 text-sm text-dark-400 hover:text-dark-200 hover:bg-dark-800 border border-dark-700 rounded-lg transition-colors"
            >
              + New Sprint
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function SprintCard({ sprint, onStart, onComplete, completing, onGenerateReport, statusBadge }: {
  sprint: Sprint;
  onStart?: () => void;
  onComplete?: () => void;
  completing?: boolean;
  onGenerateReport?: () => void;
  statusBadge?: (s: Sprint['status']) => string;
}) {
  const badge = statusBadge ? statusBadge(sprint.status) : 'bg-dark-700 text-dark-400';
  const daysLeft = sprint.status === 'active'
    ? Math.ceil((new Date(sprint.end_date).getTime() - Date.now()) / 86400000)
    : null;

  return (
    <div className="bg-dark-800 border border-dark-700 rounded-lg p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-dark-100 truncate">{sprint.name}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded flex-shrink-0 ${badge}`}>{sprint.status}</span>
          </div>
          {sprint.goal && <p className="text-xs text-dark-500 mt-0.5 truncate">{sprint.goal}</p>}
          <p className="text-xs text-dark-600 mt-1">
            {new Date(sprint.start_date).toLocaleDateString()} → {new Date(sprint.end_date).toLocaleDateString()}
            {daysLeft !== null && (
              <span className={`ml-2 ${daysLeft < 0 ? 'text-red-400' : daysLeft <= 2 ? 'text-yellow-400' : 'text-dark-500'}`}>
                ({daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`})
              </span>
            )}
          </p>
        </div>
      </div>
      <div className="flex gap-2 mt-2">
        {onStart && (
          <button onClick={onStart} className="text-xs px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-md">
            Start Sprint
          </button>
        )}
        {onComplete && (
          <button onClick={onComplete} disabled={completing} className="text-xs px-2.5 py-1 bg-green-700 hover:bg-green-600 disabled:opacity-50 text-white rounded-md">
            {completing ? 'Completing...' : 'Complete Sprint'}
          </button>
        )}
        {onGenerateReport && sprint.status !== 'planned' && (
          <button onClick={onGenerateReport} className="text-xs px-2.5 py-1 text-dark-400 hover:text-dark-200 hover:bg-dark-700 rounded-md border border-dark-600">
            ✨ Report
          </button>
        )}
      </div>
    </div>
  );
}
