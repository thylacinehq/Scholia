import { useEffect, useState, useCallback } from 'react';
import { format } from 'date-fns';
import { superAdminApi } from '../../services/api';

interface AuditLog {
  id: string;
  action: string;
  resource_type?: string;
  resource_id?: string;
  details: Record<string, unknown>;
  ip_address?: string;
  created_at: string;
  actor_name?: string;
  actor_email?: string;
  tenant_id?: string;
}

const ACTION_COLORS: Record<string, string> = {
  login: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  logout: 'text-dark-400 bg-dark-800 border-dark-700',
  create: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  update: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  delete: 'text-red-400 bg-red-500/10 border-red-500/20',
  disable: 'text-red-400 bg-red-500/10 border-red-500/20',
  enable: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
};

function getActionColor(action: string) {
  for (const [key, cls] of Object.entries(ACTION_COLORS)) {
    if (action.toLowerCase().includes(key)) return cls;
  }
  return 'text-dark-400 bg-dark-800 border-dark-700';
}

export default function SuperAdminAuditLog() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const limit = 50;

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      if (search) params.set('action', search);
      // Super admin gets tenant-level audit logs by querying each tenant
      // For now show platform-level logs via super admin API
      const res = await superAdminApi.get(`/audit?${params}`);
      setLogs(res.data.data?.logs || []);
      setTotal(res.data.data?.total || 0);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [search, offset]);

  useEffect(() => { loadLogs(); }, [loadLogs]);

  const totalPages = Math.ceil(total / limit);
  const currentPage = Math.floor(offset / limit) + 1;

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-black text-dark-900 dark:text-white">Audit Log</h1>
        <p className="text-dark-500 text-sm mt-1">Platform-wide activity trail</p>
      </div>

      {/* Search */}
      <div className="flex items-center gap-3 mb-6">
        <div className="flex-1 relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setOffset(0); }}
            placeholder="Filter by action..."
            className="input-field pl-9"
          />
        </div>
        <button onClick={loadLogs} className="btn-secondary">Refresh</button>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-dark-900 border border-dark-100 dark:border-dark-800 rounded-xl overflow-hidden">
        <table className="data-table w-full">
          <thead>
            <tr>
              <th>Action</th>
              <th>Actor</th>
              <th>Resource</th>
              <th>Details</th>
              <th>IP</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="text-center py-12 text-dark-500 text-sm">Loading...</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-12 text-dark-500 text-sm">No audit logs found</td></tr>
            ) : logs.map(log => (
              <tr key={log.id} className="hover:bg-dark-50 dark:hover:bg-dark-800/50">
                <td>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${getActionColor(log.action)}`}>
                    {log.action}
                  </span>
                </td>
                <td>
                  <div className="text-sm font-medium text-dark-900 dark:text-dark-100">{log.actor_name || '—'}</div>
                  <div className="text-xs text-dark-500">{log.actor_email}</div>
                </td>
                <td>
                  <div className="text-xs text-dark-600">{log.resource_type || '—'}</div>
                  {log.resource_id && (
                    <div className="text-[10px] text-dark-700 font-mono">{log.resource_id.slice(0, 8)}...</div>
                  )}
                </td>
                <td>
                  <div className="text-xs text-dark-500 max-w-[180px] truncate">
                    {Object.keys(log.details).length > 0 ? JSON.stringify(log.details).slice(0, 60) : '—'}
                  </div>
                </td>
                <td className="text-xs text-dark-600 font-mono">{log.ip_address || '—'}</td>
                <td className="text-xs text-dark-500 whitespace-nowrap">
                  {format(new Date(log.created_at), 'MMM d, h:mm:ss a')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <span className="text-sm text-dark-500">
            Showing {offset + 1}–{Math.min(offset + limit, total)} of {total} entries
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setOffset(Math.max(0, offset - limit))}
              disabled={offset === 0}
              className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40"
            >
              ← Prev
            </button>
            <span className="text-sm text-dark-500">{currentPage} / {totalPages}</span>
            <button
              onClick={() => setOffset(offset + limit)}
              disabled={currentPage >= totalPages}
              className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
