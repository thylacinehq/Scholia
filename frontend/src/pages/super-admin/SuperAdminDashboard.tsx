import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { superAdminApi } from '../../services/api';

interface Stats {
  total_tenants: string;
  active_tenants: string;
  inactive_tenants: string;
  new_this_month: string;
  total_users: string;
}

const statCards = [
  { key: 'total_tenants', label: 'Total Tenants', color: 'text-blue-400', bg: 'bg-blue-500/10' },
  { key: 'active_tenants', label: 'Active Tenants', color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  { key: 'inactive_tenants', label: 'Inactive / Disabled', color: 'text-red-400', bg: 'bg-red-500/10' },
  { key: 'total_users', label: 'Total Users', color: 'text-amber-400', bg: 'bg-amber-500/10' },
  { key: 'new_this_month', label: 'New This Month', color: 'text-pulse-400', bg: 'bg-pulse-500/10' },
];

const quickActions = [
  {
    title: 'Manage Tenants',
    desc: 'Create, enable or disable customer organisations',
    icon: '⊡',
    color: 'from-pulse-500/20 to-violet-500/10',
    border: 'border-pulse-500/20',
    to: '/super-admin/tenants',
    dot: 'bg-pulse-400',
  },
  {
    title: 'Email Settings',
    desc: 'Configure Gmail OAuth2 or SMTP for system emails',
    icon: '✉',
    color: 'from-emerald-500/20 to-teal-500/10',
    border: 'border-emerald-500/20',
    to: '/super-admin/email-settings',
    dot: 'bg-emerald-400',
  },
  {
    title: 'AI Providers',
    desc: 'Register and manage AI model providers',
    icon: '⚡',
    color: 'from-amber-500/20 to-orange-500/10',
    border: 'border-amber-500/20',
    to: '/super-admin/ai-providers',
    dot: 'bg-amber-400',
  },
];

export default function SuperAdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    superAdminApi.get('/tenants/stats')
      .then(res => setStats(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-black text-dark-900 dark:text-white">Control Center</h1>
        <p className="text-dark-500 text-sm mt-1">Platform overview — manage all tenants from here</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        {statCards.map((card) => (
          <div key={card.key} className="bg-white dark:bg-dark-900 border border-dark-100 dark:border-dark-800 rounded-xl p-5">
            <div className={`text-3xl font-black mb-1 ${card.color}`}>
              {loading ? '—' : stats ? (stats as unknown as Record<string, string>)[card.key] || '0' : '0'}
            </div>
            <div className="text-xs font-semibold text-dark-400 dark:text-dark-500">{card.label}</div>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid md:grid-cols-3 gap-5">
        {quickActions.map((action) => (
          <Link
            key={action.title}
            to={action.to}
            className={`bg-gradient-to-br ${action.color} border ${action.border} rounded-xl p-6 hover:scale-[1.02] transition-all duration-200 group block`}
          >
            <div className="flex items-start gap-4">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl bg-dark-900/30 border ${action.border}`}>
                {action.icon}
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <div className={`w-2 h-2 rounded-full ${action.dot}`} />
                  <h3 className="font-bold text-dark-900 dark:text-white text-sm">{action.title}</h3>
                </div>
                <p className="text-xs text-dark-500 leading-relaxed">{action.desc}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
