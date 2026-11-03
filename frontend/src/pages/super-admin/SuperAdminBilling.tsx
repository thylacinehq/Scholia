import { useEffect, useState } from 'react';
import { superAdminApi } from '../../services/api';
import toast from 'react-hot-toast';

interface Tenant {
  id: string;
  organisation_name: string;
  slug: string;
  plan: string;
  status: string;
  user_count?: string;
  message_count?: string;
  created_at: string;
}

const PLANS = [
  {
    key: 'free',
    name: 'Free',
    price: '$0',
    color: 'from-dark-700 to-dark-800',
    border: 'border-dark-600',
    badge: 'bg-dark-700 text-dark-300',
    features: ['Up to 5 members', '10K message history', '1 workspace', '500MB storage'],
    limits: { members: 5, history: '10K', storage: '500MB' },
  },
  {
    key: 'starter',
    name: 'Starter',
    price: '$8',
    per: '/user/mo',
    color: 'from-blue-900/40 to-blue-800/20',
    border: 'border-blue-500/30',
    badge: 'bg-blue-500/20 text-blue-400',
    features: ['Up to 25 members', 'Unlimited history', '3 workspaces', '5GB storage', 'Analytics'],
    limits: { members: 25, history: 'Unlimited', storage: '5GB' },
  },
  {
    key: 'pro',
    name: 'Pro',
    price: '$15',
    per: '/user/mo',
    color: 'from-pulse-900/40 to-violet-900/20',
    border: 'border-pulse-500/30',
    badge: 'bg-pulse-500/20 text-pulse-300',
    popular: true,
    features: ['Unlimited members', 'Unlimited history', 'Unlimited workspaces', '50GB storage', 'Analytics + exports', 'Webhooks & bots', 'Priority support'],
    limits: { members: 'Unlimited', history: 'Unlimited', storage: '50GB' },
  },
  {
    key: 'business',
    name: 'Business',
    price: '$25',
    per: '/user/mo',
    color: 'from-violet-900/40 to-purple-900/20',
    border: 'border-violet-500/30',
    badge: 'bg-violet-500/20 text-violet-400',
    features: ['Everything in Pro', '500GB storage', 'SSO/SAML', 'Advanced audit logs', 'Retention policies', 'SLA 99.9%'],
    limits: { members: 'Unlimited', history: 'Unlimited', storage: '500GB' },
  },
  {
    key: 'enterprise',
    name: 'Enterprise',
    price: 'Custom',
    color: 'from-amber-900/40 to-orange-900/20',
    border: 'border-amber-500/30',
    badge: 'bg-amber-500/20 text-amber-400',
    features: ['Everything in Business', 'Unlimited storage', 'Custom contract', 'Dedicated support', 'Custom integrations', 'On-premise option'],
    limits: { members: 'Unlimited', history: 'Unlimited', storage: 'Unlimited' },
  },
];

export default function SuperAdminBilling() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);

  useEffect(() => {
    superAdminApi.get('/tenants')
      .then((r: { data: { data: Tenant[] | { tenants?: Tenant[] } } }) => {
        const d = r.data.data;
        setTenants((Array.isArray(d) ? d : (d as { tenants?: Tenant[] }).tenants || []) as Tenant[]);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  async function changePlan(tenantId: string, plan: string) {
    setUpdatingId(tenantId);
    try {
      await superAdminApi.patch(`/tenants/${tenantId}`, { plan });
      setTenants(prev => prev.map(t => t.id === tenantId ? { ...t, plan } : t));
      setSelectedTenant(prev => prev?.id === tenantId ? { ...prev, plan } : prev);
      toast.success('Plan updated');
    } catch {
      toast.error('Failed to update plan');
    } finally {
      setUpdatingId(null);
    }
  }

  const planCounts = PLANS.reduce((acc, p) => {
    acc[p.key] = tenants.filter(t => t.plan === p.key).length;
    return acc;
  }, {} as Record<string, number>);

  const mrr = tenants.reduce((sum, t) => {
    const plan = PLANS.find(p => p.key === t.plan);
    if (!plan || !plan.price.startsWith('$') || t.status !== 'active') return sum;
    const price = parseInt(plan.price.slice(1));
    const users = parseInt(t.user_count || '1');
    return sum + (price === 0 ? 0 : price * Math.max(users, 1));
  }, 0);

  return (
    <div className="p-8 space-y-8 max-w-7xl">
      <div>
        <h1 className="text-2xl font-black text-white">Billing & Plans</h1>
        <p className="text-dark-400 text-sm mt-1">Manage subscription plans across all tenants</p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-dark-900 border border-dark-700 rounded-2xl p-5">
          <div className="text-2xl font-black text-white">{tenants.filter(t => t.status === 'active').length}</div>
          <div className="text-xs text-dark-400 mt-0.5">Active Tenants</div>
        </div>
        <div className="bg-dark-900 border border-dark-700 rounded-2xl p-5">
          <div className="text-2xl font-black text-emerald-400">
            ${mrr.toLocaleString()}
          </div>
          <div className="text-xs text-dark-400 mt-0.5">Est. MRR</div>
          <div className="text-[10px] text-dark-600 mt-1">Based on per-user pricing</div>
        </div>
        <div className="bg-dark-900 border border-dark-700 rounded-2xl p-5">
          <div className="text-2xl font-black text-pulse-400">{planCounts.pro || 0}</div>
          <div className="text-xs text-dark-400 mt-0.5">Pro Plan Tenants</div>
        </div>
        <div className="bg-dark-900 border border-dark-700 rounded-2xl p-5">
          <div className="text-2xl font-black text-amber-400">{(planCounts.business || 0) + (planCounts.enterprise || 0)}</div>
          <div className="text-xs text-dark-400 mt-0.5">Business + Enterprise</div>
        </div>
      </div>

      {/* Plan overview cards */}
      <div>
        <h2 className="text-sm font-bold text-dark-300 mb-4 uppercase tracking-wider">Available Plans</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {PLANS.map(plan => (
            <div key={plan.key} className={`relative bg-gradient-to-br ${plan.color} border ${plan.border} rounded-2xl p-4`}>
              {plan.popular && (
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 text-[10px] font-bold px-2 py-0.5 bg-pulse-500 text-white rounded-full">
                  POPULAR
                </div>
              )}
              <div className="flex items-center justify-between mb-3">
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full uppercase ${plan.badge}`}>{plan.name}</span>
                <span className="text-xs text-dark-500 bg-dark-800/60 px-1.5 py-0.5 rounded-full">{planCounts[plan.key] || 0} tenants</span>
              </div>
              <div className="text-xl font-black text-white">{plan.price}</div>
              {plan.per && <div className="text-[10px] text-dark-500">{plan.per}</div>}
              <ul className="mt-3 space-y-1">
                {plan.features.slice(0, 4).map(f => (
                  <li key={f} className="text-[10px] text-dark-400 flex items-start gap-1">
                    <span className="text-emerald-500 flex-shrink-0">✓</span> {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Tenant billing table */}
      <div className="bg-dark-900 border border-dark-700 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-dark-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Tenant Subscriptions</h2>
          <span className="text-xs text-dark-500">{tenants.length} tenants</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin w-6 h-6 rounded-full border-2 border-pulse-500 border-t-transparent" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-[10px] text-dark-500 uppercase tracking-wider border-b border-dark-800">
                  <th className="px-5 py-3 text-left">Tenant</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Current Plan</th>
                  <th className="px-5 py-3 text-right">Users</th>
                  <th className="px-5 py-3 text-left">Change Plan</th>
                  <th className="px-5 py-3 text-left">Since</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t, i) => (
                  <tr key={t.id} className={`${i < tenants.length - 1 ? 'border-b border-dark-800' : ''} hover:bg-dark-800/30 transition-colors`}>
                    <td className="px-5 py-3">
                      <div className="text-sm font-semibold text-white">{t.organisation_name}</div>
                      <div className="text-[10px] text-dark-600 font-mono">{t.slug}</div>
                    </td>
                    <td className="px-5 py-3">
                      <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium capitalize ${
                        t.status === 'active' ? 'bg-emerald-500/20 text-emerald-400' :
                        t.status === 'suspended' ? 'bg-red-500/20 text-red-400' :
                        'bg-dark-700 text-dark-400'
                      }`}>{t.status}</span>
                    </td>
                    <td className="px-5 py-3">
                      {(() => {
                        const plan = PLANS.find(p => p.key === t.plan);
                        return plan ? (
                          <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium capitalize ${plan.badge}`}>
                            {plan.name}
                          </span>
                        ) : <span className="text-xs text-dark-500">{t.plan}</span>;
                      })()}
                    </td>
                    <td className="px-5 py-3 text-sm text-dark-300 text-right">{t.user_count || '—'}</td>
                    <td className="px-5 py-3">
                      <select
                        value={t.plan}
                        onChange={e => changePlan(t.id, e.target.value)}
                        disabled={updatingId === t.id}
                        className="input-dark text-xs py-1 pr-6 min-w-[110px] disabled:opacity-50"
                      >
                        {PLANS.map(p => (
                          <option key={p.key} value={p.key}>{p.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-3 text-xs text-dark-500">
                      {new Date(t.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
