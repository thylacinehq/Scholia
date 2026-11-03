import { useState, useEffect, useRef } from 'react';
import api from '../../services/api';
import { useTaskStore } from '../../stores/taskStore';
import { useProjectStore } from '../../stores/projectStore';
import toast from 'react-hot-toast';

interface ParsedDraft {
  title: string;
  description?: string;
  dueDate?: string;
  priority?: string;
  assigneeIds?: string[];
  tagIds?: string[];
}

interface Props {
  onClose: () => void;
  defaultBoardId?: string;
}

export default function QuickAddTaskModal({ onClose, defaultBoardId }: Props) {
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<ParsedDraft | null>(null);
  const [parsing, setParsin] = useState(false);
  const [creating, setCreating] = useState(false);
  const [aiUnavailable, setAiUnavailable] = useState(false);
  const [boardId, setBoardId] = useState(defaultBoardId || '');
  const inputRef = useRef<HTMLInputElement>(null);
  const { createTask } = useTaskStore();
  const { spaces } = useProjectStore();

  // Flatten all boards from spaces
  const allBoards = spaces.flatMap(s => [
    ...s.boards,
    ...s.folders.flatMap(f => [] as typeof s.boards),
  ]);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleParse = async () => {
    if (!text.trim()) return;
    setParsin(true);
    try {
      const res = await api.post('/ai/parse-task', { text: text.trim(), boardId: boardId || undefined });
      setDraft(res.data.data);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status: number; data?: { aiUnavailable?: boolean } } };
      if (axiosErr?.response?.status === 503) {
        setAiUnavailable(true);
        // Fallback: use text as title
        setDraft({ title: text.trim() });
      } else {
        toast.error('Failed to parse task');
      }
    } finally {
      setParsin(false);
    }
  };

  const handleCreate = async () => {
    if (!draft?.title || !boardId) {
      if (!boardId) { toast.error('Select a board first'); return; }
      return;
    }
    setCreating(true);
    try {
      // Find default group for the board
      const boardRes = await api.get(`/boards/${boardId}`).catch(() => null);
      const groups = boardRes?.data?.data?.groups || [];
      const groupId = groups[0]?.id;
      if (!groupId) { toast.error('Board has no groups'); setCreating(false); return; }

      await createTask({
        board_id: boardId,
        group_id: groupId,
        title: draft.title,
        description: draft.description,
        due_date: draft.dueDate,
        priority: draft.priority || 'medium',
        assignee_ids: draft.assigneeIds,
        tag_ids: draft.tagIds,
      } as Parameters<typeof createTask>[0]);

      toast.success('Task created');
      onClose();
    } catch {
      toast.error('Failed to create task');
    } finally {
      setCreating(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !draft) { e.preventDefault(); handleParse(); }
    if (e.key === 'Enter' && draft) { e.preventDefault(); handleCreate(); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/60" onClick={onClose}>
      <div className="w-full max-w-lg bg-dark-900 border border-dark-700 rounded-xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-dark-700">
          <span className="text-base">✨</span>
          <span className="text-sm font-medium text-dark-200">Quick Add Task</span>
          <span className="ml-auto text-xs text-dark-500">Esc to close</span>
        </div>

        <div className="p-4 space-y-3">
          {/* Board selector */}
          <div className="flex items-center gap-2">
            <label className="text-xs text-dark-400 w-14 flex-shrink-0">Board</label>
            <select
              value={boardId}
              onChange={e => setBoardId(e.target.value)}
              className="flex-1 bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-200 focus:outline-none focus:border-pulse-500"
            >
              <option value="">Select a board...</option>
              {allBoards.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          {/* Text input */}
          {!draft && (
            <>
              <input
                ref={inputRef}
                type="text"
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={aiUnavailable ? 'Task title...' : 'e.g. Buy domain by friday @sara #marketing'}
                className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-500 focus:outline-none"
              />
              {!aiUnavailable && (
                <p className="text-xs text-dark-600">Press Enter to parse with AI, or type a plain title</p>
              )}
              <div className="flex justify-end gap-2">
                <button onClick={onClose} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
                {!aiUnavailable ? (
                  <button
                    onClick={handleParse}
                    disabled={!text.trim() || parsing}
                    className="text-sm bg-pulse-600 hover:bg-pulse-500 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg"
                  >
                    {parsing ? 'Parsing...' : '✨ Parse'}
                  </button>
                ) : (
                  <button
                    onClick={() => { setDraft({ title: text.trim() }); }}
                    disabled={!text.trim()}
                    className="text-sm bg-pulse-600 hover:bg-pulse-500 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg"
                  >
                    Continue
                  </button>
                )}
              </div>
            </>
          )}

          {/* Draft preview */}
          {draft && (
            <>
              <div className="bg-dark-800 border border-dark-700 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-dark-500 uppercase tracking-wide">Preview</span>
                  <button onClick={() => setDraft(null)} className="text-xs text-dark-500 hover:text-dark-200">Edit</button>
                </div>
                <p className="text-sm font-medium text-dark-100">{draft.title}</p>
                {draft.description && <p className="text-xs text-dark-400">{draft.description}</p>}
                <div className="flex flex-wrap gap-2 text-xs">
                  {draft.dueDate && (
                    <span className="px-1.5 py-0.5 bg-dark-700 rounded text-dark-300">📅 {draft.dueDate}</span>
                  )}
                  {draft.priority && draft.priority !== 'medium' && (
                    <span className="px-1.5 py-0.5 bg-dark-700 rounded text-dark-300">⚡ {draft.priority}</span>
                  )}
                  {draft.assigneeIds && draft.assigneeIds.length > 0 && (
                    <span className="px-1.5 py-0.5 bg-dark-700 rounded text-dark-300">👤 {draft.assigneeIds.length} assignee(s)</span>
                  )}
                  {draft.tagIds && draft.tagIds.length > 0 && (
                    <span className="px-1.5 py-0.5 bg-dark-700 rounded text-dark-300">🏷 {draft.tagIds.length} tag(s)</span>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={onClose} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
                <button
                  onClick={handleCreate}
                  disabled={creating || !boardId}
                  className="text-sm bg-pulse-600 hover:bg-pulse-500 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg"
                >
                  {creating ? 'Creating...' : 'Create Task'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
