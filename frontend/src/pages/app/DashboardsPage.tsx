import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDashboardStore } from '../../stores/dashboardStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

export default function DashboardsPage() {
  const navigate = useNavigate();
  const { dashboards, loading, fetchDashboards, createDashboard } = useDashboardStore();
  const { workspace } = useWorkspaceStore();

  useEffect(() => {
    if (workspace?.id) fetchDashboards(workspace.id);
  }, [workspace?.id]);

  const handleCreate = async () => {
    if (!workspace?.id) return;
    try {
      const d = await createDashboard({
        name: 'New Dashboard',
        workspace_id: workspace.id,
        is_private: false,
      });
      navigate(`/app/dashboards/${d.id}`);
    } catch {
      toast.error('Failed to create dashboard');
    }
  };

  return (
    <div className="flex flex-col h-full bg-dark-900 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-dark-700 flex-shrink-0">
        <div>
          <h1 className="text-lg font-semibold text-dark-100">Dashboards</h1>
          <p className="text-xs text-dark-500 mt-0.5">Visualize your project data</p>
        </div>
        <button
          onClick={handleCreate}
          className="flex items-center gap-1.5 px-4 py-2 bg-pulse-600 hover:bg-pulse-500 text-white text-sm rounded-lg transition-colors"
        >
          + New Dashboard
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading && dashboards.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map(i => (
              <div key={i} className="h-32 bg-dark-800 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : dashboards.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <div className="text-5xl mb-4">📊</div>
            <h2 className="text-dark-300 font-medium mb-2">No dashboards yet</h2>
            <p className="text-dark-600 text-sm mb-4">Create a dashboard to visualize your project metrics</p>
            <button
              onClick={handleCreate}
              className="px-4 py-2 bg-pulse-600 hover:bg-pulse-500 text-white text-sm rounded-lg transition-colors"
            >
              Create your first dashboard
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {dashboards.map(d => (
              <button
                key={d.id}
                onClick={() => navigate(`/app/dashboards/${d.id}`)}
                className="text-left p-4 bg-dark-800 border border-dark-700 hover:border-pulse-500/50 rounded-xl transition-all group"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="w-10 h-10 bg-pulse-500/20 rounded-lg flex items-center justify-center text-pulse-400 text-lg flex-shrink-0">
                    📊
                  </div>
                  {d.is_private && (
                    <span className="text-[10px] bg-dark-700 text-dark-400 px-1.5 py-0.5 rounded">Private</span>
                  )}
                </div>
                <h3 className="font-medium text-dark-100 group-hover:text-white transition-colors truncate">{d.name}</h3>
                {d.description && (
                  <p className="text-xs text-dark-500 mt-0.5 truncate">{d.description}</p>
                )}
                <div className="flex items-center justify-between mt-3">
                  <span className="text-xs text-dark-600">
                    {d.widget_count ?? 0} widget{(d.widget_count ?? 0) !== 1 ? 's' : ''}
                  </span>
                  {d.updated_at && (
                    <span className="text-xs text-dark-700">
                      {format(new Date(d.updated_at), 'MMM d')}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
