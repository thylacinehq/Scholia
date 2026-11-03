import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';

const loginSchema = z.object({
  slug: z.string().min(1, 'Workspace URL is required').regex(/^[a-z0-9-]+$/, 'Invalid workspace URL'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

const leftPanelFeatures = [
  { icon: '🧠', text: 'AI-powered smart notifications' },
  { icon: '🧵', text: 'Inline thread visibility' },
  { icon: '🔍', text: 'Semantic search across all history' },
  { icon: '🎯', text: 'Focus mode with AI catch-up' },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSlug, setForgotSlug] = useState('');
  const [totpRequired, setTotpRequired] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [pendingCreds, setPendingCreds] = useState<LoginForm | null>(null);

  const { register, handleSubmit, formState: { errors }, watch } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginForm) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/login', data);
      const { access_token, refresh_token, user } = res.data.data;
      setAuth(access_token, refresh_token, user);
      navigate('/app');
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: { error?: string; totp_required?: boolean } } })?.response?.data;
      if (errData?.totp_required) {
        setPendingCreds(data);
        setTotpRequired(true);
        return;
      }
      toast.error(errData?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const submitTotp = async () => {
    if (!pendingCreds || totpCode.length !== 6) return;
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { ...pendingCreds, totp_code: totpCode });
      const { access_token, refresh_token, user } = res.data.data;
      setAuth(access_token, refresh_token, user);
      navigate('/app');
    } catch {
      toast.error('Invalid authenticator code');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!forgotEmail || !forgotSlug) {
      toast.error('Please enter your email and workspace URL');
      return;
    }
    try {
      await api.post('/auth/forgot-password', { email: forgotEmail, slug: forgotSlug });
      toast.success('If that account exists, a reset link has been sent');
      setShowForgot(false);
    } catch {
      toast.error('Something went wrong');
    }
  };

  const slugValue = watch('slug');

  return (
    <div className="min-h-screen flex">
      {/* Left — Branding */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5 }}
        className="hidden lg:flex flex-col justify-between w-[52%] hero-gradient p-12 relative overflow-hidden"
      >
        {/* Background decoration */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_rgba(99,102,241,0.2)_0%,_transparent_60%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,_rgba(139,92,246,0.15)_0%,_transparent_60%)]" />
        <div className="absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)', backgroundSize: '28px 28px' }} />

        <div className="relative z-10">
          <Link to="/" className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pulse-400 to-violet-500 flex items-center justify-center text-white font-black text-lg shadow-xl shadow-pulse-500/30">
              P
            </div>
            <span className="text-xl font-black text-white">Pulse</span>
          </Link>
        </div>

        <div className="relative z-10">
          <h1 className="text-4xl md:text-5xl font-black text-white leading-tight mb-4">
            Intelligent.<br />
            <span className="gradient-text">Focused.</span><br />
            World-Class.
          </h1>
          <p className="text-dark-400 text-lg mb-10 leading-relaxed max-w-sm">
            The communication platform built for teams who value deep work and clear thinking.
          </p>
          <div className="space-y-4">
            {leftPanelFeatures.map((f) => (
              <div key={f.text} className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-dark-800/60 backdrop-blur-sm border border-dark-700/50 flex items-center justify-center text-base">
                  {f.icon}
                </div>
                <span className="text-dark-300 text-sm font-medium">{f.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-12">
          {[
            { v: '99.95%', l: 'Uptime' },
            { v: '< 500ms', l: 'Delivery' },
            { v: '70%', l: 'Less noise' },
          ].map((s) => (
            <div key={s.l}>
              <div className="text-2xl font-black text-white">{s.v}</div>
              <div className="text-xs text-dark-500 font-medium mt-0.5">{s.l}</div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Right — Sign in */}
      <div className="flex-1 bg-dark-950 flex flex-col items-center justify-center p-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="w-full max-w-[400px]"
        >
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-pulse-500 to-violet-600 flex items-center justify-center text-white font-bold text-sm">P</div>
            <span className="text-lg font-bold text-white">Pulse</span>
          </div>

          <h2 className="text-2xl font-black text-white mb-1">Sign in</h2>
          <p className="text-dark-500 text-sm mb-7">Enter your credentials to access the platform</p>

          {totpRequired ? (
            <div className="space-y-4">
              <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-pulse-500/15 border border-pulse-500/20 mx-auto mb-4">
                <svg className="w-6 h-6 text-pulse-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-white text-center">Two-Factor Authentication</h3>
              <p className="text-dark-500 text-sm text-center">Enter the 6-digit code from your authenticator app</p>
              <input
                value={totpCode}
                onChange={e => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="input-field text-center font-mono tracking-widest text-2xl py-4"
                maxLength={6}
                autoFocus
              />
              <button
                onClick={submitTotp}
                disabled={loading || totpCode.length !== 6}
                className="btn-primary w-full py-3 text-base"
              >
                {loading ? 'Verifying...' : 'Verify'}
              </button>
              <button
                onClick={() => { setTotpRequired(false); setTotpCode(''); setPendingCreds(null); }}
                className="w-full text-sm text-dark-500 hover:text-dark-300 transition-colors"
              >
                ← Back to sign in
              </button>
            </div>
          ) : !showForgot ? (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="input-label">Workspace URL</label>
                <div className="relative flex items-center">
                  <input
                    {...register('slug')}
                    placeholder="your-company"
                    className="input-field pr-32"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <span className="absolute right-3 text-xs text-dark-600 font-mono select-none">
                    .pulse.app
                  </span>
                </div>
                {errors.slug && <p className="text-red-400 text-xs mt-1">{errors.slug.message}</p>}
                {slugValue && !errors.slug && (
                  <p className="text-dark-600 text-xs mt-1">Signing into: <span className="text-pulse-400">{slugValue}.pulse.app</span></p>
                )}
              </div>

              <div>
                <label className="input-label">Email address</label>
                <input
                  {...register('email')}
                  type="email"
                  placeholder="you@company.com"
                  className="input-field"
                  autoComplete="email"
                />
                {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="input-label mb-0">Password</label>
                  <button
                    type="button"
                    onClick={() => setShowForgot(true)}
                    className="text-xs text-pulse-400 hover:text-pulse-300 transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  {...register('password')}
                  type="password"
                  placeholder="••••••••"
                  className="input-field"
                  autoComplete="current-password"
                />
                {errors.password && <p className="text-red-400 text-xs mt-1">{errors.password.message}</p>}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full py-3 text-base mt-2"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    Signing in...
                  </span>
                ) : 'Sign in'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <button onClick={() => setShowForgot(false)} className="text-sm text-pulse-400 hover:text-pulse-300 flex items-center gap-1 mb-2">
                ← Back to sign in
              </button>
              <h3 className="text-lg font-bold text-white mb-4">Reset your password</h3>
              <div>
                <label className="input-label">Workspace URL</label>
                <input
                  value={forgotSlug}
                  onChange={(e) => setForgotSlug(e.target.value)}
                  placeholder="your-company"
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Email address</label>
                <input
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  type="email"
                  placeholder="you@company.com"
                  className="input-field"
                />
              </div>
              <button onClick={handleForgotPassword} className="btn-primary w-full py-3">
                Send reset link
              </button>
            </div>
          )}

          {/* Super admin hint */}
          <div className="mt-8 p-3.5 rounded-lg bg-dark-900 border border-dark-800">
            <p className="text-xs text-dark-500 font-medium mb-0.5">Super Admin?</p>
            <Link to="/super-admin/login" className="text-xs text-pulse-400 hover:text-pulse-300 transition-colors">
              Access the admin portal →
            </Link>
          </div>

          <p className="text-xs text-dark-700 text-center mt-6">
            Don't have an account? Contact your workspace administrator.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
