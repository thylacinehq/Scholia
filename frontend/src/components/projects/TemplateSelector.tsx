import { useEffect, useState } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';

interface TemplateSnapshot {
  statuses?: unknown[];
  groups?: unknown[];
  fields?: unknown[];
  views?: unknown[];
  sample_tasks?: unknown[];
}

interface Template {
  id: string;
  name: string;
  description?: string;
  is_global: boolean;
  snapshot: TemplateSnapshot;
  created_by_name?: string;
}

interface Props {
  workspaceId: string;
  spaceId: string;
  onSelect: (boardId: string, boardName: string) => void;
  onClose: () => void;
}

export default function TemplateSelector({ workspaceId, spaceId, onSelect, onClose }: Props) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState<string | null>(null);
  const [boardName, setBoardName] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    api.get(`/templates?workspace_id=${workspaceId}`)
      .then(res => setTemplates(res.data.data || []))
      .catch(() => toast.error('Failed to load templates'))
      .finally(() => setLoading(false));
  }, [workspaceId]);

  const handleApply = async () => {
    if (!selectedId) return;
    setApplying(selectedId);
    try {
      const res = await api.post(`/templates/${selectedId}/apply`, {
        space_id: spaceId,
        name: boardName.trim() || undefined,
      });
      const board = res.data.data;
      toast.success('Board created from template!');
      onSelect(board.id, board.name);
    } catch {
      toast.error('Failed to apply template');
    } finally {
      setApplying(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="bg-dark-900 border border-dark-700 rounded-2xl w-[600px] max-h-[80vh] flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-700">
          <div>
            <h2 className="text-base font-semibold text-dark-100">Board Templates</h2>
            <p className="text-xs text-dark-500 mt-0.5">Start from a pre-built structure</p>
          </div>
          <button onClick={onClose} className="text-dark-400 hover:text-dark-200 text-xl w-8 h-8 flex items-center justify-center rounded">
            ✕
          </button>
        </div>

        {/* Template grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin w-5 h-5 border-2 border-pulse-500 border-t-transparent rounded-full" />
            </div>
          ) : templates.length === 0 ? (
            <div className="text-center py-8">
              <div className="text-3xl mb-2">📐</div>
              <p className="text-dark-400 text-sm">No templates available yet.</p>
              <p className="text-dark-500 text-xs mt-1">Save a board as a template to get started.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {templates.map(tpl => (
                <button
                  key={tpl.id}
                  onClick={() => setSelectedId(selectedId === tpl.id ? null : tpl.id)}
                  className={`text-left p-4 rounded-xl border transition-all ${
                    selectedId === tpl.id
                      ? 'border-pulse-500 bg-pulse-900/30'
                      : 'border-dark-700 bg-dark-800 hover:border-dark-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <p className="text-sm font-medium text-dark-100 leading-tight">{tpl.name}</p>
                    {tpl.is_global && (
                      <span className="text-[10px] bg-pulse-900/40 text-pulse-400 px-1.5 py-0.5 rounded flex-shrink-0">
                        Global
                      </span>
                    )}
                  </div>
                  {tpl.description && (
                    <p className="text-xs text-dark-400 mb-2 line-clamp-2">{tpl.description}</p>
                  )}
                  <div className="flex flex-wrap gap-1 mt-1">
                    {tpl.snapshot.statuses && tpl.snapshot.statuses.length > 0 && (
                      <span className="text-[10px] bg-dark-700 text-dark-400 px-1.5 py-0.5 rounded">
                        {tpl.snapshot.statuses.length} statuses
                      </span>
                    )}
                    {tpl.snapshot.fields && tpl.snapshot.fields.length > 0 && (
                      <span className="text-[10px] bg-dark-700 text-dark-400 px-1.5 py-0.5 rounded">
                        {tpl.snapshot.fields.length} fields
                      </span>
                    )}
                    {tpl.snapshot.groups && tpl.snapshot.groups.length > 0 && (
                      <span className="text-[10px] bg-dark-700 text-dark-400 px-1.5 py-0.5 rounded">
                        {tpl.snapshot.groups.length} groups
                      </span>
                    )}
                    {tpl.snapshot.sample_tasks && tpl.snapshot.sample_tasks.length > 0 && (
                      <span className="text-[10px] bg-dark-700 text-dark-400 px-1.5 py-0.5 rounded">
                        {tpl.snapshot.sample_tasks.length} examples
                      </span>
                    )}
                  </div>
                  {tpl.created_by_name && !tpl.is_global && (
                    <p className="text-[10px] text-dark-600 mt-1.5">by {tpl.created_by_name}</p>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {selectedId && (
          <div className="border-t border-dark-700 px-6 py-4 space-y-3">
            <input
              value={boardName}
              onChange={e => setBoardName(e.target.value)}
              placeholder="Board name (optional, uses template name)..."
              className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setSelectedId(null)} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">
                Cancel
              </button>
              <button
                onClick={handleApply}
                disabled={!!applying}
                className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
              >
                {applying ? 'Creating...' : 'Create Board from Template'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
