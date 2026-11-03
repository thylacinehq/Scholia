import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { superAdminApi } from '../../services/api';
import { useSuperAdminStore } from '../../stores/superAdminStore';

export default function SuperAdminLogin() {
  const navigate = useNavigate();
  const { setToken } = useSuperAdminStore();
  const [passphrase, setPassphrase] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase) return;
    setLoading(true);
    try {
      const res = await superAdminApi.post('/auth/login', { passphrase });
      setToken(res.data.data.token);
      navigate('/super-admin/dashboard');
    } catch {
      toast.error('Invalid passphrase');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left branding */}
      <div className="hidden lg:flex flex-col justify-between w-[52%] hero-gradient p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(99,102,241,0.2)_0%,transparent_60%)]" />
        <div className="absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)', backgroundSize: '28px 28px' }} />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pulse-400 to-violet-500 flex items-center justify-center text-white font-black text-lg">P</div>
          <span className="text-xl font-black text-white">Pulse</span>
        </div>
        <div className="relative z-10">
          <h1 className="text-4xl md:text-5xl font-black text-white leading-tight mb-4">
            Intelligent.<br />
            Compliant.<br />
            <span className="gradient-text">World-Class.</span>
          </h1>
          <p className="text-dark-400 text-lg max-w-sm leading-relaxed">
            The Pulse Super Admin portal gives you complete control of your multi-tenant platform — tenants, billing, email and AI configuration.
          </p>
        </div>
        <div className="relative z-10 grid grid-cols-3 gap-8">
          {[
            { v: '99.95%', l: 'Uptime' },
            { v: '40+', l: 'Integrations' },
            { v: '2', l: 'Portals' },
          ].map((s) => (
            <div key={s.l} className="text-center">
              <div className="text-2xl font-black text-white">{s.v}</div>
              <div className="text-xs text-dark-500 font-medium mt-0.5">{s.l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right — login form */}
      <div className="flex-1 bg-dark-950 flex flex-col items-center justify-center p-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-[380px]"
        >
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
            SUPER ADMIN PORTAL
          </div>
          <h2 className="text-2xl font-black text-white mb-1">Sign in</h2>
          <p className="text-dark-500 text-sm mb-7">Enter your credentials to access the platform</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="input-label">Passphrase</label>
              <div className="relative">
                <input
                  type={show ? 'text' : 'password'}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter admin passphrase"
                  className="input-field pr-10"
                  autoComplete="off"
                />
                <button type="button" onClick={() => setShow(!show)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500 hover:text-dark-300 text-sm">
                  {show ? '🙈' : '👁️'}
                </button>
              </div>
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          {/* Credentials hint */}
          <div className="mt-8 p-4 rounded-lg bg-dark-900 border border-dark-800">
            <p className="text-xs text-dark-500 font-semibold uppercase tracking-wide mb-2">Super Admin</p>
            <p className="text-xs text-dark-400">admin@pulse.com</p>
            <p className="text-xs text-dark-600">Password: ••••••••••••••</p>
            <button
              className="text-xs text-pulse-400 hover:text-pulse-300 mt-2 transition-colors"
              onClick={() => { setPassphrase('504AGU@Gigaset'); setShow(false); }}
            >
              Use Admin
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
