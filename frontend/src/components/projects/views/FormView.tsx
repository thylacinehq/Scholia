import { useEffect, useState, useCallback } from 'react';
import api from '../../../services/api';
import toast from 'react-hot-toast';

interface FormQuestion {
  id: string;
  label: string;
  type: 'text' | 'long_text' | 'number' | 'email' | 'url' | 'select';
  required: boolean;
  mapsTo: string; // 'title' | 'description' | <fieldId>
  options?: string[];
}

interface FormConfig {
  questions: FormQuestion[];
  defaults?: { groupId?: string; statusId?: string };
}

interface BoardForm {
  id: string;
  title: string;
  description?: string;
  slug: string;
  is_active: boolean;
  config: FormConfig;
}

interface FormField {
  id: string;
  name: string;
  field_type: string;
}

interface Props {
  boardId: string;
}

export default function FormView({ boardId }: Props) {
  const [forms, setForms] = useState<BoardForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [fields, setFields] = useState<FormField[]>([]);
  const [activeFormId, setActiveFormId] = useState<string | null>(null);
  const [editingForm, setEditingForm] = useState<BoardForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newFormTitle, setNewFormTitle] = useState('');

  const loadForms = useCallback(async () => {
    try {
      const res = await api.get(`/boards/${boardId}/forms`);
      setForms(res.data.data || []);
      if (res.data.data?.length > 0 && !activeFormId) {
        setActiveFormId(res.data.data[0].id);
        setEditingForm(JSON.parse(JSON.stringify(res.data.data[0])));
      }
    } catch {
      toast.error('Failed to load forms');
    } finally {
      setLoading(false);
    }
  }, [boardId, activeFormId]);

  useEffect(() => {
    loadForms();
    api.get(`/boards/${boardId}/fields`).then(res => {
      setFields(res.data.data || []);
    }).catch(() => {});
  }, [boardId]);

  const handleCreateForm = async () => {
    if (!newFormTitle.trim()) return;
    try {
      const res = await api.post(`/boards/${boardId}/forms`, {
        title: newFormTitle.trim(),
        config: { questions: [], defaults: {} },
      });
      const created = res.data.data;
      setForms(prev => [created, ...prev]);
      setActiveFormId(created.id);
      setEditingForm(JSON.parse(JSON.stringify(created)));
      setShowCreate(false);
      setNewFormTitle('');
      toast.success('Form created');
    } catch {
      toast.error('Failed to create form');
    }
  };

  const handleSave = async () => {
    if (!editingForm) return;
    setSaving(true);
    try {
      const res = await api.patch(`/forms/${editingForm.id}`, {
        title: editingForm.title,
        description: editingForm.description,
        config: editingForm.config,
        is_active: editingForm.is_active,
      });
      setForms(prev => prev.map(f => f.id === editingForm.id ? res.data.data : f));
      toast.success('Form saved');
    } catch {
      toast.error('Failed to save form');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteForm = async (formId: string) => {
    if (!confirm('Delete this form? This cannot be undone.')) return;
    try {
      await api.delete(`/forms/${formId}`);
      setForms(prev => prev.filter(f => f.id !== formId));
      if (activeFormId === formId) {
        const remaining = forms.filter(f => f.id !== formId);
        setActiveFormId(remaining[0]?.id || null);
        setEditingForm(remaining[0] ? JSON.parse(JSON.stringify(remaining[0])) : null);
      }
      toast.success('Form deleted');
    } catch {
      toast.error('Failed to delete form');
    }
  };

  const addQuestion = () => {
    if (!editingForm) return;
    const newQ: FormQuestion = {
      id: crypto.randomUUID(),
      label: 'New Question',
      type: 'text',
      required: false,
      mapsTo: 'title',
    };
    setEditingForm(prev => prev ? {
      ...prev,
      config: { ...prev.config, questions: [...(prev.config.questions || []), newQ] },
    } : null);
  };

  const updateQuestion = (qIdx: number, updates: Partial<FormQuestion>) => {
    if (!editingForm) return;
    const qs = [...editingForm.config.questions];
    qs[qIdx] = { ...qs[qIdx], ...updates };
    setEditingForm(prev => prev ? { ...prev, config: { ...prev.config, questions: qs } } : null);
  };

  const removeQuestion = (qIdx: number) => {
    if (!editingForm) return;
    const qs = editingForm.config.questions.filter((_, i) => i !== qIdx);
    setEditingForm(prev => prev ? { ...prev, config: { ...prev.config, questions: qs } } : null);
  };

  const moveQuestion = (from: number, to: number) => {
    if (!editingForm) return;
    const qs = [...editingForm.config.questions];
    const [moved] = qs.splice(from, 1);
    qs.splice(to, 0, moved);
    setEditingForm(prev => prev ? { ...prev, config: { ...prev.config, questions: qs } } : null);
  };

  const publicUrl = editingForm ? `${window.location.origin}/f/${editingForm.slug}` : '';

  const mapsToOptions = [
    { value: 'title', label: 'Task Title' },
    { value: 'description', label: 'Task Description' },
    ...fields.map(f => ({ value: f.id, label: `Field: ${f.name}` })),
  ];

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-spin w-6 h-6 border-2 border-pulse-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left: form list */}
      <div className="w-56 border-r border-dark-700 flex flex-col bg-dark-900 flex-shrink-0">
        <div className="p-3 border-b border-dark-700">
          <button
            onClick={() => setShowCreate(true)}
            className="w-full text-sm bg-pulse-600 hover:bg-pulse-500 text-white rounded-lg py-1.5 px-3 transition-colors"
          >
            + New Form
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {forms.map(f => (
            <button
              key={f.id}
              onClick={() => {
                setActiveFormId(f.id);
                setEditingForm(JSON.parse(JSON.stringify(f)));
              }}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                activeFormId === f.id
                  ? 'bg-pulse-900/40 border border-pulse-700 text-pulse-300'
                  : 'text-dark-300 hover:bg-dark-800'
              }`}
            >
              <div className="font-medium truncate">{f.title}</div>
              <div className={`text-[10px] mt-0.5 ${f.is_active ? 'text-green-500' : 'text-dark-500'}`}>
                {f.is_active ? 'Active' : 'Inactive'}
              </div>
            </button>
          ))}
          {forms.length === 0 && (
            <p className="text-xs text-dark-500 p-2 text-center">No forms yet</p>
          )}
        </div>
      </div>

      {/* Right: form editor */}
      {editingForm ? (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top bar */}
          <div className="flex items-center justify-between px-5 py-3 border-b border-dark-700 bg-dark-900 flex-shrink-0">
            <div className="flex items-center gap-3">
              <input
                value={editingForm.title}
                onChange={e => setEditingForm(prev => prev ? { ...prev, title: e.target.value } : null)}
                className="bg-transparent text-dark-100 font-semibold text-base focus:outline-none border-b border-transparent focus:border-pulse-500 pb-0.5"
              />
              <label className="flex items-center gap-1.5 text-xs text-dark-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingForm.is_active}
                  onChange={e => setEditingForm(prev => prev ? { ...prev, is_active: e.target.checked } : null)}
                  className="accent-pulse-500"
                />
                Active
              </label>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-pulse-400 hover:text-pulse-300 transition-colors"
              >
                Preview
              </a>
              <button
                onClick={handleSave}
                disabled={saving}
                className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
              <button
                onClick={() => handleDeleteForm(editingForm.id)}
                className="text-xs text-red-400 hover:text-red-300 px-2 py-1.5 rounded transition-colors"
              >
                Delete
              </button>
            </div>
          </div>

          {/* Share URL */}
          <div className="px-5 py-2 bg-dark-800/50 border-b border-dark-700 flex items-center gap-2">
            <span className="text-xs text-dark-400">Public URL:</span>
            <code className="text-xs text-pulse-300 flex-1 truncate">{publicUrl}</code>
            <button
              onClick={() => { navigator.clipboard.writeText(publicUrl); toast.success('Copied!'); }}
              className="text-xs text-dark-400 hover:text-dark-200 transition-colors px-2 py-1 rounded"
            >
              Copy
            </button>
          </div>

          {/* Questions list */}
          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-dark-200">Questions ({editingForm.config.questions?.length || 0})</h3>
              <button
                onClick={addQuestion}
                className="text-xs text-pulse-400 hover:text-pulse-300 transition-colors"
              >
                + Add Question
              </button>
            </div>

            {editingForm.config.questions?.map((q, idx) => (
              <div key={q.id} className="bg-dark-800 border border-dark-700 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  {/* Drag handle - simplified */}
                  <div className="flex flex-col gap-0.5 cursor-grab text-dark-600 px-1">
                    <div className="w-1 h-1 rounded-full bg-current" />
                    <div className="w-1 h-1 rounded-full bg-current" />
                    <div className="w-1 h-1 rounded-full bg-current" />
                  </div>
                  <input
                    value={q.label}
                    onChange={e => updateQuestion(idx, { label: e.target.value })}
                    className="flex-1 bg-dark-700 border border-dark-600 rounded-lg px-3 py-1.5 text-sm text-dark-100 focus:outline-none focus:border-pulse-500"
                    placeholder="Question label..."
                  />
                  <div className="flex items-center gap-2">
                    {idx > 0 && (
                      <button onClick={() => moveQuestion(idx, idx - 1)} className="text-dark-500 hover:text-dark-300 text-xs">↑</button>
                    )}
                    {idx < editingForm.config.questions.length - 1 && (
                      <button onClick={() => moveQuestion(idx, idx + 1)} className="text-dark-500 hover:text-dark-300 text-xs">↓</button>
                    )}
                    <button onClick={() => removeQuestion(idx)} className="text-red-500 hover:text-red-400 text-xs">✕</button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-xs text-dark-500 mb-1 block">Input Type</label>
                    <select
                      value={q.type}
                      onChange={e => updateQuestion(idx, { type: e.target.value as FormQuestion['type'] })}
                      className="w-full bg-dark-700 border border-dark-600 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none focus:border-pulse-500"
                    >
                      <option value="text">Short Text</option>
                      <option value="long_text">Long Text</option>
                      <option value="number">Number</option>
                      <option value="email">Email</option>
                      <option value="url">URL</option>
                      <option value="select">Select</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-dark-500 mb-1 block">Maps To</label>
                    <select
                      value={q.mapsTo}
                      onChange={e => updateQuestion(idx, { mapsTo: e.target.value })}
                      className="w-full bg-dark-700 border border-dark-600 rounded-lg px-2 py-1.5 text-sm text-dark-100 focus:outline-none focus:border-pulse-500"
                    >
                      {mapsToOptions.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-1.5 text-xs text-dark-400 cursor-pointer pb-1.5">
                      <input
                        type="checkbox"
                        checked={q.required}
                        onChange={e => updateQuestion(idx, { required: e.target.checked })}
                        className="accent-pulse-500"
                      />
                      Required
                    </label>
                  </div>
                </div>
              </div>
            ))}

            {editingForm.config.questions?.length === 0 && (
              <div className="text-center py-12 space-y-3">
                <div className="text-3xl">📋</div>
                <p className="text-dark-400 text-sm">No questions yet. Add your first question to get started.</p>
                <button
                  onClick={addQuestion}
                  className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-4 py-2 rounded-lg transition-colors"
                >
                  Add First Question
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-center space-y-4">
          <div>
            <div className="text-3xl mb-3">📋</div>
            <p className="text-dark-300 font-medium mb-1">No forms yet</p>
            <p className="text-dark-500 text-sm mb-4">Create a form to collect task submissions from outside your team.</p>
            <button
              onClick={() => setShowCreate(true)}
              className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-4 py-2 rounded-lg transition-colors"
            >
              Create First Form
            </button>
          </div>
        </div>
      )}

      {/* Create form modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowCreate(false)}>
          <div className="bg-dark-900 border border-dark-700 rounded-xl p-5 w-80 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-medium text-dark-100 mb-3">Create Form</h3>
            <input
              autoFocus
              type="text"
              placeholder="Form title..."
              value={newFormTitle}
              onChange={e => setNewFormTitle(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCreateForm(); if (e.key === 'Escape') setShowCreate(false); }}
              className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => setShowCreate(false)} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
              <button onClick={handleCreateForm} className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-4 py-1.5 rounded-lg transition-colors">Create</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
