import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useTaskStore } from '../../stores/taskStore';
import { useProjectStore } from '../../stores/projectStore';
import { useChannelStore } from '../../stores/channelStore';
import toast from 'react-hot-toast';

interface ActionItem {
  title: string;
  description?: string | null;
  priority?: string | null;
  assigneeHint?: string | null;
}

interface Props {
  onClose: () => void;
  defaultBoardId?: string;
}

export default function ImportFromChannelModal({ onClose, defaultBoardId }: Props) {
  const [channelId, setChannelId] = useState('');
  const [boardId, setBoardId] = useState(defaultBoardId || '');
  const [items, setItems] = useState<ActionItem[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [aiUnavailable, setAiUnavailable] = useState(false);

  const { createTask } = useTaskStore();
  const { spaces } = useProjectStore();
  const { channels } = useChannelStore();

  const allBoards = spaces.flatMap(s => s.boards);
  const textChannels = channels.filter(c => c.type !== 'dm');

  const handleExtract = async () => {
    if (!channelId) { toast.error('Select a channel'); return; }
    setLoading(true);
    setItems([]);
    setSelected(new Set());
    try {
      const res = await api.post('/ai/channel-action-items', { channelId });
      const tasks = (res.data.data?.tasks || []) as ActionItem[];
      setItems(tasks);
      setSelected(new Set(tasks.map((_, i) => i)));
      if (!tasks.length) toast('No action items found in recent messages', { icon: 'ℹ️' });
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status: number } };
      if (axiosErr?.response?.status === 503) {
        setAiUnavailable(true);
        toast.error('AI is not configured');
      } else {
        toast.error('Failed to extract action items');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!boardId) { toast.error('Select a board'); return; }
    if (!selected.size) { toast.error('Select at least one item'); return; }
    setCreating(true);
    try {
      const boardRes = await api.get(`/boards/${boardId}`).catch(() => null);
      const groupId = boardRes?.data?.data?.groups?.[0]?.id;
      if (!groupId) { toast.error('Board has no groups'); setCreating(false); return; }

      const toCreate = items.filter((_, i) => selected.has(i));
      await Promise.all(toCreate.map(item =>
        createTask({
          board_id: boardId,
          group_id: groupId,
          title: item.title,
          description: item.description || undefined,
          priority: item.priority || 'medium',
        } as Parameters<typeof createTask>[0])
      ));
      toast.success(`Created ${toCreate.length} task${toCreate.length !== 1 ? 's' : ''}`);
      onClose();
    } catch {
      toast.error('Failed to create tasks');
    } finally {
      setCreating(false);
    }
  };

  const toggleAll = () => {
    if (selected.size === items.length) setSelected(new Set());
    else setSelected(new Set(items.map((_, i) => i)));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div className="w-full max-w-lg bg-dark-900 border border-dark-700 rounded-xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-dark-700">
          <div className="flex items-center gap-2">
            <span className="text-base">✨</span>
            <span className="text-sm font-medium text-dark-200">Import Action Items from Channel</span>
          </div>
          <button onClick={onClose} className="text-dark-500 hover:text-dark-200 text-lg leading-none">×</button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-dark-400 mb-1 block">Channel</label>
              <select
                value={channelId}
                onChange={e => setChannelId(e.target.value)}
                className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-200 focus:outline-none focus:border-pulse-500"
              >
                <option value="">Select channel...</option>
                {textChannels.map(c => (
                  <option key={c.id} value={c.id}>#{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-dark-400 mb-1 block">Target Board</label>
              <select
                value={boardId}
                onChange={e => setBoardId(e.target.value)}
                className="w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-200 focus:outline-none focus:border-pulse-500"
              >
                <option value="">Select board...</option>
                {allBoards.map(b => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handleExtract}
            disabled={!channelId || loading || aiUnavailable}
            className="w-full py-2 bg-dark-800 hover:bg-dark-700 disabled:opacity-50 border border-dark-700 rounded-lg text-sm text-dark-200 transition-colors"
          >
            {loading ? 'Scanning messages...' : '✨ Extract Action Items'}
          </button>

          {items.length > 0 && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs text-dark-400">{selected.size}/{items.length} selected</span>
                <button onClick={toggleAll} className="text-xs text-pulse-400 hover:text-pulse-300">
                  {selected.size === items.length ? 'Deselect all' : 'Select all'}
                </button>
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {items.map((item, i) => (
                  <label key={i} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-dark-800 cursor-pointer hover:bg-dark-750">
                    <input
                      type="checkbox"
                      checked={selected.has(i)}
                      onChange={() => {
                        const next = new Set(selected);
                        if (next.has(i)) next.delete(i); else next.add(i);
                        setSelected(next);
                      }}
                      className="mt-0.5 accent-pulse-500"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-dark-200">{item.title}</p>
                      {item.description && <p className="text-xs text-dark-500 truncate">{item.description}</p>}
                    </div>
                    {item.priority && item.priority !== 'medium' && (
                      <span className="text-xs text-dark-500 flex-shrink-0">{item.priority}</span>
                    )}
                  </label>
                ))}
              </div>
            </>
          )}

          {!loading && items.length === 0 && channelId && (
            <p className="text-xs text-dark-500 text-center py-2">
              Click "Extract Action Items" to scan recent messages
            </p>
          )}
        </div>

        {items.length > 0 && (
          <div className="flex justify-end gap-2 px-4 py-3 border-t border-dark-700">
            <button onClick={onClose} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
            <button
              onClick={handleCreate}
              disabled={creating || !selected.size || !boardId}
              className="text-sm bg-pulse-600 hover:bg-pulse-500 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg"
            >
              {creating ? 'Creating...' : `Create ${selected.size} Task${selected.size !== 1 ? 's' : ''}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
