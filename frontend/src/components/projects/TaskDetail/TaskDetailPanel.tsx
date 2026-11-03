import { useEffect, useState } from 'react';
import { useTaskStore, Task } from '../../../stores/taskStore';
import { useProjectStore, BoardStatus, CustomField } from '../../../stores/projectStore';
import { useWorkspaceStore } from '../../../stores/workspaceStore';
import { formatFieldValue } from '../fields/registry';
import { RelationshipFieldCell } from '../fields/RelationshipField';
import CommentThread from './CommentThread';
import Checklist from './Checklist';
import ActivityFeed from './ActivityFeed';
import SubtaskList from './SubtaskList';
import DependencyList from './DependencyList';
import TimePanel from './TimePanel';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import api from '../../../services/api';

interface AISuggestion { title: string; estimateMinutes: number | null }
interface AIFieldSuggestion { value: unknown; explanation: string }

interface Props {
  taskId: string;
  onClose: () => void;
  onSubtaskClick?: (taskId: string) => void;
}

type Tab = 'overview' | 'subtasks' | 'checklist' | 'comments' | 'activity' | 'time';

export default function TaskDetailPanel({ taskId, onClose, onSubtaskClick }: Props) {
  const { selectedTask, fetchTaskDetail, fetchTaskComments, fetchTaskActivity, updateTask, setAssignees, setFieldValue, loadingDetail } = useTaskStore();
  const { currentBoard } = useProjectStore();
  const { members } = useWorkspaceStore();
  const [tab, setTab] = useState<Tab>('overview');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  // AI state
  const [aiAvailable, setAiAvailable] = useState(true);
  const [aiBreakdownLoading, setAiBreakdownLoading] = useState(false);
  const [aiSubtasks, setAiSubtasks] = useState<AISuggestion[]>([]);
  const [selectedSubtasks, setSelectedSubtasks] = useState<Set<number>>(new Set());
  const [creatingSubtasks, setCreatingSubtasks] = useState(false);
  const [aiFieldSuggestions, setAiFieldSuggestions] = useState<Record<string, AIFieldSuggestion>>({});

  useEffect(() => {
    fetchTaskDetail(taskId);
    fetchTaskComments(taskId);
    fetchTaskActivity(taskId);
  }, [taskId]);

  if (loadingDetail || !selectedTask) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="animate-spin w-6 h-6 border-2 border-pulse-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  const task = selectedTask;
  const statuses: BoardStatus[] = currentBoard?.statuses || [];
  const fields: CustomField[] = currentBoard?.fields || [];

  const handleStatusChange = async (statusId: string) => {
    try {
      await updateTask(task.id, { status_id: statusId } as Partial<Task>);
    } catch {
      toast.error('Failed to update status');
    }
  };

  const handlePriorityChange = async (priority: string) => {
    await updateTask(task.id, { priority } as Partial<Task>);
  };

  const handleTitleSave = async () => {
    if (!titleDraft.trim()) return;
    await updateTask(task.id, { title: titleDraft.trim() } as Partial<Task>);
    setEditingTitle(false);
  };

  const handleDescSave = async () => {
    await updateTask(task.id, { description: descDraft } as Partial<Task>);
    setEditingDesc(false);
  };

  const handleDueDateChange = async (date: string) => {
    await updateTask(task.id, { due_date: date || undefined } as Partial<Task>);
  };

  const handleAssigneeToggle = async (userId: string) => {
    const current = task.assignees.map(a => a.user_id);
    const next = current.includes(userId) ? current.filter(id => id !== userId) : [...current, userId];
    await setAssignees(task.id, next);
    toast.success('Assignees updated');
  };

  const handleAIBreakdown = async () => {
    setAiBreakdownLoading(true);
    try {
      const res = await api.post('/ai/task-breakdown', { taskId: task.id });
      setAiSubtasks(res.data.data?.subtasks || []);
      setSelectedSubtasks(new Set((res.data.data?.subtasks || []).map((_: AISuggestion, i: number) => i)));
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { aiUnavailable?: boolean } } };
      if (e.response?.status === 503 || e.response?.data?.aiUnavailable) {
        setAiAvailable(false);
        toast.error('AI not configured');
      } else {
        toast.error('AI breakdown failed');
      }
    } finally {
      setAiBreakdownLoading(false);
    }
  };

  const handleCreateSelectedSubtasks = async () => {
    if (!selectedSubtasks.size) return;
    setCreatingSubtasks(true);
    try {
      const toCreate = aiSubtasks.filter((_, i) => selectedSubtasks.has(i));
      for (const s of toCreate) {
        await api.post('/tasks', {
          board_id: task.board_id,
          parent_task_id: task.id,
          title: s.title,
          time_estimate_minutes: s.estimateMinutes ?? undefined,
        });
      }
      toast.success(`Created ${toCreate.length} subtask${toCreate.length > 1 ? 's' : ''}`);
      setAiSubtasks([]);
      setSelectedSubtasks(new Set());
    } catch {
      toast.error('Failed to create subtasks');
    } finally {
      setCreatingSubtasks(false);
    }
  };

  const handleAIFieldFill = async (fieldId: string) => {
    try {
      const res = await api.post('/ai/field-autofill', { taskId: task.id, fieldId });
      const suggestion = res.data.data?.suggestion as AIFieldSuggestion;
      if (suggestion) {
        setAiFieldSuggestions(prev => ({ ...prev, [fieldId]: suggestion }));
      }
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { aiUnavailable?: boolean } } };
      if (e.response?.status === 503 || e.response?.data?.aiUnavailable) {
        setAiAvailable(false);
      } else {
        toast.error('AI field suggestion failed');
      }
    }
  };

  const PRIORITIES = ['urgent','high','normal','low'];
  const PRIORITY_COLORS: Record<string, string> = {
    urgent: 'text-red-400',
    high: 'text-orange-400',
    normal: 'text-blue-400',
    low: 'text-dark-400',
  };

  return (
    <div className="flex flex-col h-full bg-dark-900 border-l border-dark-700 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-dark-700 flex-shrink-0">
        <div className="flex items-center gap-2 text-xs text-dark-500">
          {task.board_name && <span>{task.board_name}</span>}
          {task.group_name && <><span>›</span><span>{task.group_name}</span></>}
        </div>
        <div className="flex items-center gap-2">
          {task.is_milestone && (
            <span className="text-xs bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded">Milestone</span>
          )}
          <button onClick={onClose} className="text-dark-400 hover:text-dark-200 text-lg leading-none">✕</button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="p-5 space-y-5">
          {/* Title */}
          {editingTitle ? (
            <div>
              <input
                autoFocus
                value={titleDraft}
                onChange={e => setTitleDraft(e.target.value)}
                onBlur={handleTitleSave}
                onKeyDown={e => { if (e.key === 'Enter') handleTitleSave(); if (e.key === 'Escape') setEditingTitle(false); }}
                className="w-full text-xl font-semibold bg-dark-800 border border-pulse-500 rounded-lg px-3 py-2 text-dark-100 focus:outline-none"
              />
            </div>
          ) : (
            <h2
              onClick={() => { setEditingTitle(true); setTitleDraft(task.title); }}
              className="text-xl font-semibold text-dark-100 cursor-pointer hover:bg-dark-800 rounded-lg px-1 py-0.5 -mx-1 transition-colors"
            >
              {task.title}
            </h2>
          )}

          {/* Status + Priority row */}
          <div className="flex items-center flex-wrap gap-3">
            <select
              value={task.status_id || ''}
              onChange={e => handleStatusChange(e.target.value)}
              className="bg-dark-800 border border-dark-700 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-pulse-500"
              style={{ color: task.status_color || undefined }}
            >
              {statuses.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>

            <select
              value={task.priority}
              onChange={e => handlePriorityChange(e.target.value)}
              className={`bg-dark-800 border border-dark-700 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-pulse-500 ${PRIORITY_COLORS[task.priority]}`}
            >
              {PRIORITIES.map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
            </select>

            <div className="flex items-center gap-1.5">
              <span className="text-xs text-dark-500">Start:</span>
              <input
                type="date"
                value={task.start_date ? format(new Date(task.start_date), 'yyyy-MM-dd') : ''}
                onChange={e => updateTask(task.id, { start_date: e.target.value || undefined } as Partial<Task>)}
                className="bg-dark-800 border border-dark-700 rounded px-2 py-1 text-sm text-dark-200 focus:outline-none focus:border-pulse-500"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs text-dark-500">Due:</span>
              <input
                type="date"
                value={task.due_date ? format(new Date(task.due_date), 'yyyy-MM-dd') : ''}
                onChange={e => handleDueDateChange(e.target.value)}
                className="bg-dark-800 border border-dark-700 rounded px-2 py-1 text-sm text-dark-200 focus:outline-none focus:border-pulse-500"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs text-dark-500">Est:</span>
              <input
                type="number"
                min={0}
                value={task.time_estimate_minutes ?? ''}
                onChange={e => updateTask(task.id, { time_estimate_minutes: e.target.value ? parseInt(e.target.value) : undefined } as Partial<Task>)}
                placeholder="min"
                className="w-16 bg-dark-800 border border-dark-700 rounded px-2 py-1 text-sm text-dark-200 focus:outline-none focus:border-pulse-500"
              />
            </div>

            <button
              onClick={() => updateTask(task.id, { is_milestone: !task.is_milestone } as Partial<Task>)}
              className={`text-xs px-2 py-1 rounded border transition-colors ${
                task.is_milestone
                  ? 'bg-amber-500/20 border-amber-500/30 text-amber-400'
                  : 'bg-dark-800 border-dark-700 text-dark-500 hover:text-dark-300'
              }`}
            >
              ◆ {task.is_milestone ? 'Milestone' : 'Mark milestone'}
            </button>
          </div>

          {/* Assignees */}
          <div>
            <label className="block text-xs font-medium text-dark-500 uppercase tracking-wider mb-2">Assignees</label>
            <div className="flex flex-wrap gap-2">
              {task.assignees.map(a => (
                <div
                  key={a.user_id}
                  onClick={() => handleAssigneeToggle(a.user_id)}
                  className="flex items-center gap-1.5 bg-dark-800 hover:bg-dark-700 border border-dark-700 rounded-full px-2.5 py-1 cursor-pointer transition-colors"
                >
                  <div className="w-4 h-4 rounded-full bg-pulse-700 flex items-center justify-center text-[9px] font-bold text-white">
                    {a.display_name?.[0]?.toUpperCase()}
                  </div>
                  <span className="text-xs text-dark-200">{a.display_name}</span>
                  <span className="text-dark-500 text-xs">✕</span>
                </div>
              ))}
              <div className="relative group">
                <button className="flex items-center gap-1 text-xs text-dark-500 hover:text-dark-300 bg-dark-800 border border-dark-700 border-dashed rounded-full px-2.5 py-1 transition-colors">
                  + Assign
                </button>
                <div className="absolute z-50 top-full left-0 mt-1 bg-dark-800 border border-dark-700 rounded-lg shadow-xl min-w-[160px] hidden group-hover:block">
                  {members
                    .filter(m => !task.assignees.some(a => a.user_id === m.id))
                    .slice(0, 10)
                    .map(m => (
                      <button
                        key={m.id}
                        onClick={() => handleAssigneeToggle(m.id)}
                        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-dark-700 text-sm text-dark-200 text-left"
                      >
                        <div className="w-5 h-5 rounded-full bg-pulse-700 flex items-center justify-center text-[9px] text-white font-bold">
                          {(m.display_name || m.email)?.[0]?.toUpperCase()}
                        </div>
                        {m.display_name || m.email}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-medium text-dark-500 uppercase tracking-wider mb-2">Description</label>
            {editingDesc ? (
              <div>
                <textarea
                  autoFocus
                  value={descDraft}
                  onChange={e => setDescDraft(e.target.value)}
                  className="w-full bg-dark-800 border border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 resize-none focus:outline-none min-h-[100px]"
                  rows={5}
                />
                <div className="flex gap-2 mt-2">
                  <button onClick={handleDescSave} className="text-xs bg-pulse-600 hover:bg-pulse-500 text-white px-3 py-1 rounded">Save</button>
                  <button onClick={() => setEditingDesc(false)} className="text-xs text-dark-400 hover:text-dark-200 px-2 py-1">Cancel</button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => { setEditingDesc(true); setDescDraft(task.description || ''); }}
                className="text-sm text-dark-300 cursor-pointer hover:bg-dark-800 rounded-lg px-2 py-2 -mx-2 min-h-[36px] transition-colors"
              >
                {task.description || <span className="text-dark-600 italic">Add a description...</span>}
              </div>
            )}
          </div>

          {/* Custom fields */}
          {fields.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-dark-500 uppercase tracking-wider mb-2">Fields</label>
              <div className="space-y-2">
                {fields.filter(f => !f.archived_at).map(field => {
                  const fv = task.field_values.find(v => v.field_id === field.id);
                  const suggestion = aiFieldSuggestions[field.id];
                  return (
                    <div key={field.id}>
                      <div className="flex items-center gap-1">
                        <div className="flex-1">
                          <FieldEditor
                            field={field}
                            value={fv?.value}
                            onSave={(val) => setFieldValue(task.id, field.id, val)}
                            boardId={task.board_id}
                          />
                        </div>
                        {aiAvailable && (
                          <button
                            onClick={() => handleAIFieldFill(field.id)}
                            className="text-[10px] text-dark-600 hover:text-pulse-400 transition-colors px-1 shrink-0"
                            title="AI suggest value"
                          >
                            ✨
                          </button>
                        )}
                      </div>
                      {suggestion && (
                        <div className="ml-8 mt-1 p-2 bg-dark-800 border border-dark-700 rounded-lg text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-dark-300">Suggestion: <strong>{String(suggestion.value)}</strong></span>
                            <div className="flex gap-1 shrink-0">
                              <button
                                onClick={() => {
                                  setFieldValue(task.id, field.id, suggestion.value);
                                  setAiFieldSuggestions(prev => { const n = {...prev}; delete n[field.id]; return n; });
                                }}
                                className="text-[10px] bg-pulse-600 text-white px-2 py-0.5 rounded"
                              >Apply</button>
                              <button
                                onClick={() => setAiFieldSuggestions(prev => { const n = {...prev}; delete n[field.id]; return n; })}
                                className="text-[10px] text-dark-500 hover:text-dark-300"
                              >✕</button>
                            </div>
                          </div>
                          <p className="text-dark-600 mt-0.5">{suggestion.explanation}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="border-t border-dark-700">
          <div className="flex px-5 overflow-x-auto">
            {(['overview', 'subtasks', 'checklist', 'comments', 'time', 'activity'] as Tab[]).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-3 py-3 text-sm capitalize border-b-2 whitespace-nowrap transition-colors ${
                  tab === t
                    ? 'border-pulse-500 text-pulse-400'
                    : 'border-transparent text-dark-500 hover:text-dark-300'
                }`}
              >
                {t}
                {t === 'subtasks' && task.subtask_count > 0 && (
                  <span className="ml-1 text-xs text-dark-500">({task.subtask_count})</span>
                )}
                {t === 'comments' && useTaskStore.getState().selectedTaskComments.length > 0 && (
                  <span className="ml-1 text-xs text-dark-500">({useTaskStore.getState().selectedTaskComments.length})</span>
                )}
              </button>
            ))}
          </div>
          <div className="p-5">
            {tab === 'overview' && (
              <div className="space-y-4">
                <div className="space-y-2 text-sm text-dark-300">
                  <p><span className="text-dark-500">Created:</span> {format(new Date(task.created_at), 'MMM d, yyyy')}</p>
                  {task.sprint_points != null && <p><span className="text-dark-500">Sprint points:</span> {task.sprint_points}</p>}
                </div>
                <DependencyList taskId={task.id} />
              </div>
            )}
            {tab === 'subtasks' && (
              <div className="space-y-3">
                {/* AI Breakdown */}
                {aiAvailable && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-dark-500">AI Subtasks</span>
                    <button
                      onClick={handleAIBreakdown}
                      disabled={aiBreakdownLoading}
                      className="flex items-center gap-1 text-xs text-pulse-400 hover:text-pulse-300 transition-colors disabled:opacity-50"
                    >
                      {aiBreakdownLoading ? '...' : '✨ Break down'}
                    </button>
                  </div>
                )}
                {aiSubtasks.length > 0 && (
                  <div className="bg-dark-800 border border-dark-700 rounded-lg p-3 space-y-2">
                    <p className="text-xs font-medium text-dark-400">AI Suggestions — select to create:</p>
                    {aiSubtasks.map((s, i) => (
                      <label key={i} className="flex items-start gap-2 cursor-pointer text-xs">
                        <input
                          type="checkbox"
                          checked={selectedSubtasks.has(i)}
                          onChange={e => {
                            const next = new Set(selectedSubtasks);
                            if (e.target.checked) next.add(i); else next.delete(i);
                            setSelectedSubtasks(next);
                          }}
                          className="mt-0.5 accent-pulse-500"
                        />
                        <span className="flex-1 text-dark-200">{s.title}</span>
                        {s.estimateMinutes && <span className="text-dark-600">{s.estimateMinutes}m</span>}
                      </label>
                    ))}
                    <div className="flex justify-end gap-2 pt-1">
                      <button onClick={() => setAiSubtasks([])} className="text-xs text-dark-500 hover:text-dark-300">Dismiss</button>
                      <button
                        onClick={handleCreateSelectedSubtasks}
                        disabled={creatingSubtasks || !selectedSubtasks.size}
                        className="text-xs bg-pulse-600 hover:bg-pulse-500 text-white px-3 py-1 rounded transition-colors disabled:opacity-50"
                      >
                        {creatingSubtasks ? 'Creating...' : `Create ${selectedSubtasks.size}`}
                      </button>
                    </div>
                  </div>
                )}
                <SubtaskList
                  parentTask={task}
                  onTaskClick={id => onSubtaskClick?.(id) || onClose()}
                />
              </div>
            )}
            {tab === 'checklist' && <Checklist taskId={task.id} />}
            {tab === 'comments' && <CommentThread taskId={task.id} />}
            {tab === 'time' && <TimePanel taskId={task.id} />}
            {tab === 'activity' && <ActivityFeed />}
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldEditor({ field, value, onSave, boardId }: { field: CustomField; value: unknown; onSave: (v: unknown) => void; boardId?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<unknown>(value ?? '');
  const config = field.config as Record<string, unknown>;

  // Relationship field — manages its own open/close via the picker
  if (field.field_type === 'relationship') {
    return (
      <div className="flex items-start gap-2 py-0.5">
        <span className="text-xs text-dark-500 w-28 flex-shrink-0 mt-0.5">{field.name}</span>
        <div className="flex-1">
          <RelationshipFieldCell
            value={Array.isArray(value) ? (value as string[]) : (value ? [String(value)] : [])}
            boardId={boardId}
            onChange={(ids) => onSave(ids)}
          />
        </div>
      </div>
    );
  }

  // Formula — read-only, computed server-side
  if (field.field_type === 'formula') {
    const displayValue = formatFieldValue(field, value);
    return (
      <div className="flex items-center gap-2 px-1 py-0.5">
        <span className="text-xs text-dark-500 w-28 flex-shrink-0">{field.name}</span>
        <span className="text-sm text-dark-300 flex-1 font-mono">{displayValue}</span>
      </div>
    );
  }

  const handleSave = () => {
    onSave(draft);
    setEditing(false);
  };

  const displayValue = formatFieldValue(field, value);

  if (editing) {
    let input = (
      <input
        autoFocus
        type="text"
        value={String(draft ?? '')}
        onChange={e => setDraft(e.target.value)}
        onBlur={handleSave}
        onKeyDown={e => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') setEditing(false); }}
        className="bg-dark-800 border border-pulse-500 rounded px-2 py-1 text-sm text-dark-100 focus:outline-none w-full"
      />
    );

    if (field.field_type === 'number' || field.field_type === 'currency') {
      input = <input autoFocus type="number" value={String(draft ?? '')} onChange={e => setDraft(Number(e.target.value))} onBlur={handleSave} className="bg-dark-800 border border-pulse-500 rounded px-2 py-1 text-sm text-dark-100 focus:outline-none w-full" />;
    } else if (field.field_type === 'date') {
      input = <input autoFocus type="date" value={String(draft ?? '')} onChange={e => setDraft(e.target.value)} onBlur={handleSave} className="bg-dark-800 border border-pulse-500 rounded px-2 py-1 text-sm text-dark-100 focus:outline-none" />;
    } else if (field.field_type === 'checkbox') {
      onSave(!value);
      setEditing(false);
      return null;
    } else if (field.field_type === 'dropdown') {
      const opts = (config.options as Array<{ id: string; label: string }>) || [];
      input = (
        <select autoFocus value={String(draft ?? '')} onChange={e => { setDraft(e.target.value); onSave(e.target.value); setEditing(false); }} className="bg-dark-800 border border-pulse-500 rounded px-2 py-1 text-sm text-dark-100 focus:outline-none w-full">
          <option value="">— None —</option>
          {opts.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      );
    } else if (field.field_type === 'long_text') {
      input = <textarea autoFocus value={String(draft ?? '')} onChange={e => setDraft(e.target.value)} onBlur={handleSave} rows={3} className="bg-dark-800 border border-pulse-500 rounded px-2 py-1 text-sm text-dark-100 focus:outline-none w-full resize-none" />;
    }

    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-dark-500 w-28 flex-shrink-0">{field.name}</span>
        <div className="flex-1">{input}</div>
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-2 hover:bg-dark-800 rounded px-1 py-0.5 -mx-1 cursor-pointer group transition-colors"
      onClick={() => { setEditing(true); setDraft(value ?? ''); }}
    >
      <span className="text-xs text-dark-500 w-28 flex-shrink-0">{field.name}</span>
      <span className={`text-sm flex-1 ${displayValue === '—' ? 'text-dark-600' : 'text-dark-200'}`}>{displayValue}</span>
    </div>
  );
}
