import { useEffect, useState } from 'react';
import { superAdminApi } from '../../services/api';

interface PlatformStats {
  tenants: { total: string; active: string; suspended: string; new_30d: string };
  users: { total: string; active: string; active_today: string; new_30d: string };
  messages: { total: string; today: string; week: string };
  activeTenantsLast7d: number;
  tenantGrowth: { date: string; count: string }[];
  topTenants: { id: string; organisation_name: string; plan: string; status: string; message_count: string; user_count: string }[];
  planDistribution: { plan: string; count: string }[];
  messageTrend: { date: string; count: string }[];
}

const planColors: Record<string, string> = {
  free: 'bg-dark-700 text-dark-300',
  starter: 'bg-blue-500/20 text-blue-400',
  pro: 'bg-pulse-500/20 text-pulse-400',
  business: 'bg-violet-500/20 text-violet-400',
  enterprise: 'bg-amber-500/20 text-amber-400',
};

const statusColors: Record<string, string> = {
  active: 'bg-emerald-500/20 text-emerald-400',
  inactive: 'bg-dark-700 text-dark-400',
  suspended: 'bg-red-500/20 text-red-400',
  pending: 'bg-yellow-500/20 text-yellow-400',
};

function MiniSparkline({ data }: { data: { date: string; count: string }[] }) {
  if (!data.length) return null;
  const values = data.map(d => parseInt(d.count));
  const max = Math.max(...values, 1);
  const W = 120, H = 32;
  const pts = values.map((v, i) => `${(i / Math.max(values.length - 1, 1)) * W},${H - (v / max) * H}`).join(' ');
  return (
    <svg width={W} height={H} className="overflow-visible">
      <polyline points={pts} fill="none" stroke="#6366f1" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function BarChart({ data, valueKey, labelKey, colorClass }: {
  data: Record<string, string>[];
  valueKey: string;
  labelKey: string;
  colorClass?: string;
}) {
  const max = Math.max(...data.map(d => parseInt(d[valueKey]) || 0), 1);
  return (
    <div className="space-y-2">
      {data.map((d, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="text-xs text-dark-300 w-28 truncate flex-shrink-0">{d[labelKey]}</span>
          <div className="flex-1 bg-dark-800 rounded-full h-1.5 overflow-hidden">
            <div
              className={`h-full rounded-full ${colorClass || 'bg-pulse-500'}`}
              style={{ width: `${(parseInt(d[valueKey]) / max) * 100}%` }}
            />
          </div>
          <span className="text-xs text-dark-400 w-10 text-right">{parseInt(d[valueKey]).toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

export default function SuperAdminPlatformAnalytics() {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    superAdminApi.get('/platform-analytics')
      .then((r: { data: { data: PlatformStats } }) => setStats(r.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 rounded-full border-2 border-pulse-500 border-t-transparent" />
      </div>
    );
  }

  if (!stats) {
    return <div className="p-8 text-dark-400">Failed to load analytics.</div>;
  }

  const statCards = [
    {
      label: 'Total Tenants',
      value: parseInt(stats.tenants.total).toLocaleString(),
      sub: `${parseInt(stats.tenants.active).toLocaleString()} active · +${parseInt(stats.tenants.new_30d)} this month`,
      color: 'from-pulse-500 to-violet-600',
      icon: '⊡',
    },
    {
      label: 'Total Users',
      value: parseInt(stats.users.total).toLocaleString(),
      sub: `${parseInt(stats.users.active_today).toLocaleString()} active today · +${parseInt(stats.users.new_30d)} this month`,
      color: 'from-blue-500 to-cyan-600',
      icon: '👥',
    },
    {
      label: 'Total Messages',
      value: parseInt(stats.messages.total).toLocaleString(),
      sub: `${parseInt(stats.messages.today).toLocaleString()} today · ${parseInt(stats.messages.week).toLocaleString()} this week`,
      color: 'from-emerald-500 to-teal-600',
      icon: '💬',
    },
    {
      label: 'Active Tenants (7d)',
      value: stats.activeTenantsLast7d.toLocaleString(),
      sub: `of ${parseInt(stats.tenants.total)} total tenants`,
      color: 'from-amber-500 to-orange-600',
      icon: '⚡',
    },
  ];

  return (
    <div className="p-8 space-y-8 max-w-6xl">
      <div>
        <h1 className="text-2xl font-black text-white">Platform Analytics</h1>
        <p className="text-dark-400 text-sm mt-1">Real-time platform-wide metrics across all tenants</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(card => (
          <div key={card.label} className="bg-dark-900 border border-dark-700 rounded-2xl p-5 space-y-3">
            <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${card.color} flex items-center justify-center text-lg`}>
              {card.icon}
            </div>
            <div>
              <div className="text-2xl font-black text-white">{card.value}</div>
              <div className="text-xs text-dark-400 font-medium mt-0.5">{card.label}</div>
            </div>
            <div className="text-xs text-dark-500">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Message trend */}
        <div className="bg-dark-900 border border-dark-700 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-4">Message Volume (14 days)</h3>
          {stats.messageTrend.length > 0 ? (
            <MessageTrendChart data={stats.messageTrend} />
          ) : (
            <div className="h-24 flex items-center justify-center text-dark-500 text-sm">No data yet</div>
          )}
        </div>

        {/* Plan distribution */}
        <div className="bg-dark-900 border border-dark-700 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-4">Plan Distribution</h3>
          {stats.planDistribution.length > 0 ? (
            <div className="space-y-3">
              {stats.planDistribution.map(p => (
                <div key={p.plan} className="flex items-center gap-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold capitalize ${planColors[p.plan] || 'bg-dark-700 text-dark-300'}`}>
                    {p.plan}
                  </span>
                  <div className="flex-1 bg-dark-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-pulse-500 to-violet-500"
                      style={{ width: `${(parseInt(p.count) / parseInt(stats.tenants.total)) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-dark-400 w-6 text-right">{p.count}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-dark-500 text-sm">No data</div>
          )}
        </div>
      </div>

      {/* Top tenants table */}
      <div className="bg-dark-900 border border-dark-700 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-dark-800">
          <h3 className="text-sm font-bold text-white">Top Tenants by Message Volume (7 days)</h3>
        </div>
        <table className="w-full">
          <thead>
            <tr className="text-[10px] text-dark-500 uppercase tracking-wider border-b border-dark-800">
              <th className="px-5 py-3 text-left">Tenant</th>
              <th className="px-5 py-3 text-left">Plan</th>
              <th className="px-5 py-3 text-left">Status</th>
              <th className="px-5 py-3 text-right">Users</th>
              <th className="px-5 py-3 text-right">Messages (7d)</th>
              <th className="px-5 py-3 text-right">Trend</th>
            </tr>
          </thead>
          <tbody>
            {stats.topTenants.map((t, i) => (
              <tr key={t.id} className={`${i < stats.topTenants.length - 1 ? 'border-b border-dark-800' : ''} hover:bg-dark-800/50`}>
                <td className="px-5 py-3 text-sm font-semibold text-white">{t.organisation_name}</td>
                <td className="px-5 py-3">
                  <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium capitalize ${planColors[t.plan] || 'bg-dark-700 text-dark-300'}`}>
                    {t.plan}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium capitalize ${statusColors[t.status] || 'bg-dark-700 text-dark-300'}`}>
                    {t.status}
                  </span>
                </td>
                <td className="px-5 py-3 text-sm text-dark-300 text-right">{parseInt(t.user_count).toLocaleString()}</td>
                <td className="px-5 py-3 text-sm text-dark-300 text-right font-semibold">{parseInt(t.message_count).toLocaleString()}</td>
                <td className="px-5 py-3 text-right">
                  <div className="flex justify-end">
                    <MiniSparkline data={stats.messageTrend} />
                  </div>
                </td>
              </tr>
            ))}
            {stats.topTenants.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-dark-500 text-sm">No data yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MessageTrendChart({ data }: { data: { date: string; count: string }[] }) {
  const values = data.map(d => parseInt(d.count));
  const max = Math.max(...values, 1);
  const W = 100, H = 80;

  const points = values.map((v, i) => ({
    x: (i / Math.max(values.length - 1, 1)) * W,
    y: H - (v / max) * H,
  }));

  const polyline = points.map(p => `${p.x},${p.y}`).join(' ');
  const area = `${points[0].x},${H} ${polyline} ${points[points.length - 1].x},${H}`;

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 100 80`} className="w-full h-24" preserveAspectRatio="none">
        <defs>
          <linearGradient id="paGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={area} fill="url(#paGrad)" />
        <polyline points={polyline} fill="none" stroke="#6366f1" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex justify-between text-[10px] text-dark-600">
        <span>{data[0]?.date?.slice(5)}</span>
        <span>{data[Math.floor(data.length / 2)]?.date?.slice(5)}</span>
        <span>{data[data.length - 1]?.date?.slice(5)}</span>
      </div>
    </div>
  );
}
