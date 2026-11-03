import { useState } from 'react';
import { useTaskStore, TaskComment } from '../../../stores/taskStore';
import { useAuthStore } from '../../../stores/authStore';
import { formatDistanceToNow } from 'date-fns';

interface Props {
  taskId: string;
}

export default function CommentThread({ taskId }: Props) {
  const { selectedTaskComments, addComment, updateComment, deleteComment } = useTaskStore();
  const { user } = useAuthStore();
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSend = async () => {
    if (!draft.trim()) return;
    setSubmitting(true);
    try {
      await addComment(taskId, draft.trim());
      setDraft('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = async (c: TaskComment) => {
    if (!editContent.trim()) return;
    await updateComment(taskId, c.id, { content: editContent.trim() });
    setEditingId(null);
  };

  return (
    <div className="space-y-4">
      {selectedTaskComments.map((c) => (
        <div key={c.id} className="flex gap-3 group">
          <div className="w-7 h-7 rounded-full bg-dark-700 flex items-center justify-center text-xs font-bold text-dark-300 flex-shrink-0">
            {c.author_name?.[0]?.toUpperCase() || '?'}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-sm font-medium text-dark-100">{c.author_name}</span>
              <span className="text-xs text-dark-500">
                {formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}
              </span>
              {c.edited_at && <span className="text-xs text-dark-600">(edited)</span>}
              {c.is_resolved && (
                <span className="text-xs bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded">Resolved</span>
              )}
            </div>
            {editingId === c.id ? (
              <div className="space-y-2">
                <textarea
                  value={editContent}
                  onChange={e => setEditContent(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-600 rounded-lg px-3 py-2 text-sm text-dark-100 resize-none focus:outline-none focus:border-pulse-500"
                  rows={3}
                />
                <div className="flex gap-2">
                  <button onClick={() => handleEdit(c)} className="text-xs bg-pulse-600 hover:bg-pulse-500 text-white px-3 py-1 rounded">Save</button>
                  <button onClick={() => setEditingId(null)} className="text-xs text-dark-400 hover:text-dark-200 px-2 py-1">Cancel</button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-dark-200 whitespace-pre-wrap">{c.content}</p>
            )}
            {c.assigned_to_name && (
              <p className="text-xs text-dark-500 mt-1">Assigned to {c.assigned_to_name}</p>
            )}
          </div>
          {user?.id === c.author_id && editingId !== c.id && (
            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                onClick={() => { setEditingId(c.id); setEditContent(c.content); }}
                className="text-xs text-dark-400 hover:text-dark-200 p-1"
              >Edit</button>
              <button
                onClick={() => updateComment(taskId, c.id, { is_resolved: !c.is_resolved })}
                className="text-xs text-dark-400 hover:text-dark-200 p-1"
              >{c.is_resolved ? 'Unresolve' : 'Resolve'}</button>
              <button
                onClick={() => deleteComment(taskId, c.id)}
                className="text-xs text-red-400 hover:text-red-300 p-1"
              >Delete</button>
            </div>
          )}
        </div>
      ))}

      <div className="flex gap-3 pt-2 border-t border-dark-700">
        <div className="w-7 h-7 rounded-full bg-dark-700 flex items-center justify-center text-xs font-bold text-dark-300 flex-shrink-0">
          {user?.display_name?.[0]?.toUpperCase() || 'U'}
        </div>
        <div className="flex-1">
          <textarea
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSend(); }}
            placeholder="Write a comment... (Ctrl+Enter to send)"
            className="w-full bg-dark-800 border border-dark-700 hover:border-dark-600 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-500 resize-none focus:outline-none transition-colors"
            rows={2}
          />
          {draft.trim() && (
            <div className="flex justify-end mt-2">
              <button
                onClick={handleSend}
                disabled={submitting}
                className="text-xs bg-pulse-600 hover:bg-pulse-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg transition-colors"
              >
                {submitting ? 'Sending...' : 'Send'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
