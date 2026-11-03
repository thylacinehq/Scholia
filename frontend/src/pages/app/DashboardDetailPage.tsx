import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDashboardStore } from '../../stores/dashboardStore';
import DashboardGrid from '../../components/projects/dashboards/DashboardGrid';
import AddWidgetModal from '../../components/projects/dashboards/AddWidgetModal';
import toast from 'react-hot-toast';

export default function DashboardDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentDashboard, loading, fetchDashboard, fetchDashboardData, updateDashboard, deleteDashboard, widgetData } = useDashboardStore();
  const [showAddWidget, setShowAddWidget] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  useEffect(() => {
    if (id) fetchDashboard(id);
  }, [id]);

  // Poll data every 60s
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(() => fetchDashboardData(id), 60_000);
    return () => clearInterval(timer);
  }, [id]);

  const handleNameSave = async () => {
    if (!nameDraft.trim() || !id) return;
    try {
      await updateDashboard(id, { name: nameDraft.trim() });
    } catch {
      toast.error('Failed to rename dashboard');
    }
    setEditingName(false);
  };

  const handleDelete = async () => {
    if (!id) return;
    if (!confirm('Delete this dashboard?')) return;
    try {
      await deleteDashboard(id);
      navigate('/app/dashboards');
      toast.success('Dashboard deleted');
    } catch {
      toast.error('Failed to delete dashboard');
    }
  };

  if (loading && !currentDashboard) {
    return (
      <div className="flex-1 flex items-center justify-center h-full">
        <div className="animate-spin w-8 h-8 border-2 border-pulse-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!currentDashboard) {
    return (
      <div className="flex-1 flex items-center justify-center h-full">
        <p className="text-dark-500">Dashboard not found</p>
      </div>
    );
  }

  const widgets = currentDashboard.widgets || [];

  return (
    <div className="flex flex-col h-full bg-dark-900 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-dark-700 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/app/dashboards')}
            className="text-dark-500 hover:text-dark-200 text-sm transition-colors"
          >
            ← Dashboards
          </button>
          {editingName ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={e => setNameDraft(e.target.value)}
              onBlur={handleNameSave}
              onKeyDown={e => { if (e.key === 'Enter') handleNameSave(); if (e.key === 'Escape') setEditingName(false); }}
              className="text-lg font-semibold bg-dark-800 border border-pulse-500 rounded-lg px-2 py-0.5 text-dark-100 focus:outline-none"
            />
          ) : (
            <h1
              className="text-lg font-semibold text-dark-100 cursor-pointer hover:bg-dark-800 rounded px-1 -mx-1 transition-colors"
              onClick={() => { setEditingName(true); setNameDraft(currentDashboard.name); }}
            >
              {currentDashboard.name}
            </h1>
          )}
          {currentDashboard.is_private && (
            <span className="text-xs bg-dark-700 text-dark-400 px-1.5 py-0.5 rounded">Private</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { if (id) fetchDashboardData(id); }}
            className="text-xs text-dark-500 hover:text-dark-300 px-2 py-1.5 rounded-lg hover:bg-dark-800 transition-colors"
          >
            ↺ Refresh
          </button>
          <button
            onClick={() => setShowAddWidget(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-pulse-600 hover:bg-pulse-500 text-white rounded-lg transition-colors"
          >
            + Add Widget
          </button>
          <button
            onClick={handleDelete}
            className="text-xs text-dark-600 hover:text-red-400 px-2 py-1.5 rounded-lg hover:bg-dark-800 transition-colors"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto">
        <DashboardGrid
          dashboardId={currentDashboard.id}
          widgets={widgets}
          widgetData={widgetData}
          onAddWidget={() => setShowAddWidget(true)}
        />
      </div>

      {showAddWidget && (
        <AddWidgetModal
          dashboardId={currentDashboard.id}
          onClose={() => { setShowAddWidget(false); if (id) fetchDashboardData(id); }}
        />
      )}
    </div>
  );
}
