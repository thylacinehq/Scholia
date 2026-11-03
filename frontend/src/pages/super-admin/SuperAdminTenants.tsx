import { useEffect, useState, Fragment } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { superAdminApi } from '../../services/api';

interface Tenant {
  id: string;
  organisation_name: string;
  legal_name: string;
  slug: string;
  organisation_email: string;
  country_code: string;
  plan: string;
  status: string;
  user_count: string;
  created_at: string;
}

const PLANS = ['free', 'starter', 'pro', 'business', 'enterprise'];
const COUNTRIES = [
  { code: 'US', name: 'United States' }, { code: 'IN', name: 'India' },
  { code: 'GB', name: 'United Kingdom' }, { code: 'AU', name: 'Australia' },
  { code: 'CA', name: 'Canada' }, { code: 'DE', name: 'Germany' },
  { code: 'SG', name: 'Singapore' }, { code: 'AE', name: 'UAE' },
];

const statusBadge = (status: string) => {
  if (status === 'active') return <span className="badge-green">Active</span>;
  if (status === 'inactive') return <span className="badge-red">Inactive</span>;
  if (status === 'pending') return <span className="badge-yellow">Pending</span>;
  return <span className="badge-gray">{status}</span>;
};

const planBadge = (plan: string) => {
  const cls: Record<string, string> = {
    free: 'badge-gray', starter: 'badge-blue', pro: 'badge-purple',
    business: 'badge-yellow', enterprise: 'badge-green',
  };
  return <span className={`badge ${cls[plan] || 'badge-gray'} capitalize`}>{plan}</span>;
};

interface CreateForm {
  organisation_name: string; legal_name: string; slug: string;
  organisation_email: string; country_code: string; plan: string; notes: string;
  admin_first_name: string; admin_last_name: string; admin_email: string; admin_phone: string;
}

const emptyForm: CreateForm = {
  organisation_name: '', legal_name: '', slug: '', organisation_email: '',
  country_code: 'US', plan: 'free', notes: '',
  admin_first_name: '', admin_last_name: '', admin_email: '', admin_phone: '',
};

export default function SuperAdminTenants() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<CreateForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    superAdminApi.get('/tenants')
      .then(res => setTenants(res.data.data || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = tenants.filter(t =>
    t.organisation_name.toLowerCase().includes(search.toLowerCase()) ||
    t.slug.toLowerCase().includes(search.toLowerCase()) ||
    t.organisation_email.toLowerCase().includes(search.toLowerCase())
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.organisation_name || !form.slug || !form.organisation_email ||
        !form.admin_first_name || !form.admin_last_name || !form.admin_email) {
      toast.error('Please fill all required fields');
      return;
    }
    setSaving(true);
    try {
      await superAdminApi.post('/tenants', form);
      toast.success('Tenant created! Onboarding email sent.');
      setShowCreate(false);
      setForm(emptyForm);
      load();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to create tenant');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (tenant: Tenant) => {
    const action = tenant.status === 'active' ? 'disable' : 'enable';
    try {
      await superAdminApi.post(`/tenants/${tenant.id}/${action}`);
      toast.success(`Tenant ${action}d`);
      load();
    } catch {
      toast.error('Action failed');
    }
  };

  const handleSlugGen = () => {
    const slug = form.organisation_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    setForm(f => ({ ...f, slug }));
  };

  return (
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-black text-dark-900 dark:text-white">Tenants</h1>
          <p className="text-dark-500 text-sm mt-0.5">{tenants.length} organisation{tenants.length !== 1 ? 's' : ''} registered</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary px-5 py-2.5 text-sm">
          + Create Tenant
        </button>
      </div>

      {/* Search */}
      <div className="mb-4">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by name, email or slug..."
          className="input-field max-w-sm bg-white dark:bg-dark-900 border-dark-200 dark:border-dark-700 text-dark-900 dark:text-dark-100"
        />
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-dark-900 border border-dark-200 dark:border-dark-800 rounded-xl overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>Organisation</th>
              <th>Email</th>
              <th>Country</th>
              <th>Plan</th>
              <th>Users</th>
              <th>Status</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="text-center py-12 text-dark-500">Loading...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-12 text-dark-500">No tenants found</td></tr>
            ) : filtered.map(tenant => (
              <tr key={tenant.id}>
                <td>
                  <div className="font-semibold text-dark-900 dark:text-dark-100">{tenant.organisation_name}</div>
                  <div className="text-xs text-dark-500">{tenant.slug}</div>
                </td>
                <td className="text-dark-600 dark:text-dark-400">{tenant.organisation_email}</td>
                <td className="text-dark-600 dark:text-dark-400">{tenant.country_code}</td>
                <td>{planBadge(tenant.plan)}</td>
                <td className="text-dark-600 dark:text-dark-400">{tenant.user_count}</td>
                <td>{statusBadge(tenant.status)}</td>
                <td className="text-dark-500 text-xs">{new Date(tenant.created_at).toLocaleDateString()}</td>
                <td>
                  <button
                    onClick={() => handleToggle(tenant)}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors ${
                      tenant.status === 'active'
                        ? 'text-red-400 border-red-500/20 bg-red-500/5 hover:bg-red-500/10'
                        : 'text-emerald-400 border-emerald-500/20 bg-emerald-500/5 hover:bg-emerald-500/10'
                    }`}
                  >
                    {tenant.status === 'active' ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create Modal */}
      <AnimatePresence>
        {showCreate && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
              onClick={() => setShowCreate(false)}
            />
            <motion.div
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              className="fixed right-0 top-0 bottom-0 w-[500px] bg-white dark:bg-dark-950 border-l border-dark-200 dark:border-dark-800 z-50 overflow-y-auto shadow-2xl"
            >
              <div className="p-6 border-b border-dark-200 dark:border-dark-800 flex items-center justify-between sticky top-0 bg-white dark:bg-dark-950 z-10">
                <h2 className="text-lg font-black text-dark-900 dark:text-white">Create New Tenant</h2>
                <button onClick={() => setShowCreate(false)} className="btn-ghost p-2 text-dark-500">✕</button>
              </div>

              <form onSubmit={handleCreate} className="p-6 space-y-5">
                {/* Organisation Details */}
                <div>
                  <h3 className="text-xs font-bold text-pulse-500 uppercase tracking-wider mb-3">Organisation Details</h3>
                  <div className="space-y-3">
                    <div>
                      <label className="input-label text-dark-600 dark:text-dark-400">Organisation Name *</label>
                      <input value={form.organisation_name}
                        onChange={e => setForm(f => ({ ...f, organisation_name: e.target.value }))}
                        onBlur={handleSlugGen}
                        placeholder="Acme Corp" className="input-field" />
                    </div>
                    <div>
                      <label className="input-label text-dark-600 dark:text-dark-400">Legal Name</label>
                      <input value={form.legal_name}
                        onChange={e => setForm(f => ({ ...f, legal_name: e.target.value }))}
                        placeholder="Acme Corporation Pvt Ltd" className="input-field" />
                    </div>
                    <div>
                      <label className="input-label text-dark-600 dark:text-dark-400">Slug (unique URL key) *</label>
                      <input value={form.slug}
                        onChange={e => setForm(f => ({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))}
                        placeholder="acme-corp" className="input-field font-mono" />
                      {form.slug && <p className="text-xs text-dark-500 mt-1">{form.slug}.pulse.app</p>}
                    </div>
                    <div>
                      <label className="input-label text-dark-600 dark:text-dark-400">Organisation Email *</label>
                      <input type="email" value={form.organisation_email}
                        onChange={e => setForm(f => ({ ...f, organisation_email: e.target.value }))}
                        placeholder="admin@acme.com" className="input-field" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="input-label text-dark-600 dark:text-dark-400">Country</label>
                        <select value={form.country_code}
                          onChange={e => setForm(f => ({ ...f, country_code: e.target.value }))}
                          className="input-field">
                          {COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="input-label text-dark-600 dark:text-dark-400">Plan</label>
                        <select value={form.plan}
                          onChange={e => setForm(f => ({ ...f, plan: e.target.value }))}
                          className="input-field">
                          {PLANS.map(p => <option key={p} value={p} className="capitalize">{p}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Admin User */}
                <div>
                  <h3 className="text-xs font-bold text-pulse-500 uppercase tracking-wider mb-3">Admin User</h3>
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="input-label text-dark-600 dark:text-dark-400">First Name *</label>
                        <input value={form.admin_first_name}
                          onChange={e => setForm(f => ({ ...f, admin_first_name: e.target.value }))}
                          placeholder="John" className="input-field" />
                      </div>
                      <div>
                        <label className="input-label text-dark-600 dark:text-dark-400">Last Name *</label>
                        <input value={form.admin_last_name}
                          onChange={e => setForm(f => ({ ...f, admin_last_name: e.target.value }))}
                          placeholder="Doe" className="input-field" />
                      </div>
                    </div>
                    <div>
                      <label className="input-label text-dark-600 dark:text-dark-400">Admin Email *</label>
                      <input type="email" value={form.admin_email}
                        onChange={e => setForm(f => ({ ...f, admin_email: e.target.value }))}
                        placeholder="john@acme.com" className="input-field" />
                    </div>
                    <div>
                      <label className="input-label text-dark-600 dark:text-dark-400">Admin Phone (optional)</label>
                      <input value={form.admin_phone}
                        onChange={e => setForm(f => ({ ...f, admin_phone: e.target.value }))}
                        placeholder="+1 9876543210" className="input-field" />
                    </div>
                    <div>
                      <label className="input-label text-dark-600 dark:text-dark-400">Notes (optional)</label>
                      <textarea value={form.notes}
                        onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                        placeholder="Internal notes about this tenant..."
                        rows={3} className="input-field resize-none" />
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary flex-1">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="btn-primary flex-1">
                    {saving ? 'Creating...' : 'Create Tenant & Send Welcome Email'}
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
