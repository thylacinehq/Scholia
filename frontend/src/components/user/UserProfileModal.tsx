import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';

interface Props {
  onClose: () => void;
  onLogout: () => void;
}

const PRESENCE_OPTIONS = [
  { value: 'online', label: 'Active', color: 'bg-emerald-400', desc: 'Available for messages' },
  { value: 'away', label: 'Away', color: 'bg-amber-400', desc: 'Will respond later' },
  { value: 'dnd', label: 'Do Not Disturb', color: 'bg-red-500', desc: 'Notifications paused' },
  { value: 'offline', label: 'Appear Offline', color: 'bg-dark-600', desc: 'Hidden from others' },
];

const EMOJIS = ['😊', '😄', '🤔', '😴', '🎯', '💪', '🚀', '☕', '🎮', '📚', '✈', '🏖', '🤒', '🔇'];

interface ProfileForm {
  display_name: string;
  first_name: string;
  last_name: string;
  status_text: string;
  status_emoji: string;
  timezone: string;
}

const STATUS_DURATION_OPTIONS = [
  { value: '', label: "Don't clear" },
  { value: '30m', label: '30 minutes' },
  { value: '1h', label: '1 hour' },
  { value: '4h', label: '4 hours' },
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This week' },
];

export default function UserProfileModal({ onClose, onLogout }: Props) {
  const { user, setUser } = useAuthStore();
  const [tab, setTab] = useState<'profile' | 'presence' | 'notifications' | 'security' | 'integrations'>('profile');
  const [saving, setSaving] = useState(false);
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSetup, setTotpSetup] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpLoading, setTotpLoading] = useState(false);

  // Quiet Hours state
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(false);
  const [quietHoursStart, setQuietHoursStart] = useState('22:00');
  const [quietHoursEnd, setQuietHoursEnd] = useState('08:00');
  const [quietHoursSaving, setQuietHoursSaving] = useState(false);

  // Status auto-expiry state
  const [statusDuration, setStatusDuration] = useState('');
  const [statusExpiresAt, setStatusExpiresAt] = useState<string | null>(null);

  // Zoom integration state
  const [zoomConnected, setZoomConnected] = useState(false);
  const [zoomEmail, setZoomEmail] = useState<string | null>(null);
  const [zoomLoading, setZoomLoading] = useState(false);

  // Google Meet integration state
  const [googleMeetConnected, setGoogleMeetConnected] = useState(false);
  const [googleMeetEmail, setGoogleMeetEmail] = useState<string | null>(null);
  const [googleMeetLoading, setGoogleMeetLoading] = useState(false);

  useEffect(() => {
    api.get('/auth/totp/status').then(r => setTotpEnabled(!!r.data.data?.enabled)).catch(() => {});
    // Fetch quiet hours settings
    api.get('/users/me/quiet-hours').then(r => {
      const data = r.data.data;
      if (data) {
        setQuietHoursEnabled(!!data.enabled);
        if (data.start) setQuietHoursStart(data.start);
        if (data.end) setQuietHoursEnd(data.end);
      }
    }).catch(() => {});
    // Fetch status expiry
    api.get('/users/me').then(r => {
      const data = r.data.data;
      if (data?.status_expires_at) {
        setStatusExpiresAt(data.status_expires_at);
      }
    }).catch(() => {});
    // Fetch Zoom connection status
    api.get('/integrations/zoom/status').then(r => {
      const data = r.data.data;
      setZoomConnected(!!data?.connected);
      setZoomEmail(data?.email ?? null);
    }).catch(() => {});
    // Fetch Google Meet connection status
    api.get('/integrations/google-meet/status').then(r => {
      const data = r.data.data;
      setGoogleMeetConnected(!!data?.connected);
      setGoogleMeetEmail(data?.email ?? null);
    }).catch(() => {});
  }, []);

  const { register, handleSubmit, watch, setValue } = useForm<ProfileForm>({
    defaultValues: {
      display_name: user?.display_name || '',
      first_name: user?.first_name || '',
      last_name: user?.last_name || '',
      status_text: user?.status_text || '',
      status_emoji: user?.status_emoji || '',
      timezone: user?.timezone || 'UTC',
    },
  });

  const statusEmoji = watch('status_emoji');

  const onSubmit = async (data: ProfileForm) => {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = { ...data };
      if (statusDuration) {
        payload.status_duration = statusDuration;
      }
      const res = await api.patch('/users/me', payload);
      setUser(res.data.data);
      if (res.data.data?.status_expires_at) {
        setStatusExpiresAt(res.data.data.status_expires_at);
      }
      toast.success('Profile updated');
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const saveQuietHours = async () => {
    setQuietHoursSaving(true);
    try {
      await api.patch('/users/me/quiet-hours', {
        enabled: quietHoursEnabled,
        start: quietHoursStart,
        end: quietHoursEnd,
      });
      toast.success('Quiet hours updated');
    } catch {
      toast.error('Failed to save quiet hours');
    } finally {
      setQuietHoursSaving(false);
    }
  };

  const setPresence = async (presence: string) => {
    try {
      await api.patch('/users/me/presence', { presence });
      setUser({ ...user!, presence });
      toast.success(`Status set to ${presence}`);
    } catch {
      toast.error('Failed to update status');
    }
  };

  const startTotpSetup = async () => {
    setTotpLoading(true);
    try {
      const res = await api.post('/auth/totp/setup');
      setTotpSetup({ qrDataUrl: res.data.data.qrDataUrl, secret: res.data.data.secret });
    } catch {
      toast.error('Failed to start 2FA setup');
    } finally {
      setTotpLoading(false);
    }
  };

  const enableTotp = async () => {
    if (!totpCode || totpCode.length !== 6) return;
    setTotpLoading(true);
    try {
      await api.post('/auth/totp/enable', { token: totpCode });
      setTotpEnabled(true);
      setTotpSetup(null);
      setTotpCode('');
      toast.success('Two-factor authentication enabled');
    } catch {
      toast.error('Invalid code — try again');
    } finally {
      setTotpLoading(false);
    }
  };

  const disableTotp = async () => {
    if (!totpCode || totpCode.length !== 6) return;
    setTotpLoading(true);
    try {
      await api.delete('/auth/totp', { data: { token: totpCode } });
      setTotpEnabled(false);
      setTotpCode('');
      toast.success('Two-factor authentication disabled');
    } catch {
      toast.error('Invalid code — try again');
    } finally {
      setTotpLoading(false);
    }
  };

  const disconnectZoom = async () => {
    setZoomLoading(true);
    try {
      await api.delete('/integrations/zoom/disconnect');
      setZoomConnected(false);
      setZoomEmail(null);
      toast.success('Zoom disconnected');
    } catch {
      toast.error('Failed to disconnect Zoom');
    } finally {
      setZoomLoading(false);
    }
  };

  const disconnectGoogleMeet = async () => {
    setGoogleMeetLoading(true);
    try {
      await api.delete('/integrations/google-meet/disconnect');
      setGoogleMeetConnected(false);
      setGoogleMeetEmail(null);
      toast.success('Google Meet disconnected');
    } catch {
      toast.error('Failed to disconnect Google Meet');
    } finally {
      setGoogleMeetLoading(false);
    }
  };

  const TABS = [
    { key: 'profile', label: 'Profile' },
    { key: 'presence', label: 'Status' },
    { key: 'notifications', label: 'Notifications' },
    { key: 'security', label: 'Security' },
    { key: 'integrations', label: 'Integrations' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.15 }}
        className="relative w-full max-w-lg bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center gap-4 px-6 py-5 border-b border-dark-800">
          <div className="relative">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-pulse-500/50 to-violet-600/50 flex items-center justify-center text-2xl font-black text-white">
              {user?.display_name?.[0]?.toUpperCase()}
            </div>
            <span className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-dark-900 ${
              user?.presence === 'online' ? 'bg-emerald-400' :
              user?.presence === 'away' ? 'bg-amber-400' :
              user?.presence === 'dnd' ? 'bg-red-500' : 'bg-dark-600'
            }`} />
          </div>
          <div className="flex-1">
            <h2 className="font-bold text-dark-100">{user?.display_name}</h2>
            <p className="text-sm text-dark-500">{user?.email}</p>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="text-xs text-dark-600 capitalize">{user?.role}</span>
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-6 pt-4">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as typeof tab)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                tab === t.key
                  ? 'bg-pulse-500/15 text-pulse-300 border border-pulse-500/20'
                  : 'text-dark-500 hover:text-dark-300 hover:bg-dark-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="px-6 py-5">
          {tab === 'profile' && (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="input-label">First Name</label>
                  <input {...register('first_name')} className="input-field" placeholder="First name" />
                </div>
                <div>
                  <label className="input-label">Last Name</label>
                  <input {...register('last_name')} className="input-field" placeholder="Last name" />
                </div>
              </div>
              <div>
                <label className="input-label">Display Name</label>
                <input {...register('display_name', { required: true })} className="input-field" />
              </div>
              <div>
                <label className="input-label">Status Message</label>
                <div className="flex gap-2">
                  <div className="relative">
                    <button type="button" className="input-field w-14 flex items-center justify-center text-lg">
                      {statusEmoji || '😊'}
                    </button>
                    <div className="absolute top-full left-0 mt-1 z-10 hidden group-focus:flex flex-wrap gap-1 p-2 bg-dark-800 border border-dark-700 rounded-xl w-48">
                      {EMOJIS.map(e => (
                        <button key={e} type="button" onClick={() => setValue('status_emoji', e)}
                          className="text-lg p-1 hover:bg-dark-700 rounded">{e}</button>
                      ))}
                    </div>
                  </div>
                  <input {...register('status_text')} className="input-field flex-1" placeholder="What are you up to?" maxLength={100} />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {EMOJIS.map(e => (
                    <button key={e} type="button" onClick={() => setValue('status_emoji', e)}
                      className={`text-base p-1 rounded hover:bg-dark-800 transition-colors ${statusEmoji === e ? 'bg-dark-800' : ''}`}>
                      {e}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="input-label">Timezone</label>
                <select {...register('timezone')} className="input-field">
                  {['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
                    'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Tokyo', 'Asia/Shanghai',
                    'Asia/Kolkata', 'Australia/Sydney'].map(tz => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end pt-2">
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {tab === 'presence' && (
            <div className="space-y-3">
              <p className="text-sm text-dark-500 mb-4">Set your availability status</p>
              {PRESENCE_OPTIONS.map(p => (
                <button
                  key={p.value}
                  onClick={() => setPresence(p.value)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all ${
                    user?.presence === p.value
                      ? 'bg-dark-800 border-pulse-500/30'
                      : 'border-dark-800 hover:bg-dark-800/50 hover:border-dark-700'
                  }`}
                >
                  <div className={`w-3 h-3 rounded-full ${p.color}`} />
                  <div className="text-left">
                    <div className="text-sm font-semibold text-dark-200">{p.label}</div>
                    <div className="text-xs text-dark-600">{p.desc}</div>
                  </div>
                  {user?.presence === p.value && (
                    <svg className="w-4 h-4 text-pulse-400 ml-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              ))}

              {/* Status Auto-Expiry */}
              <div className="pt-3 border-t border-dark-800 mt-4">
                <label className="input-label">Clear after</label>
                <select
                  value={statusDuration}
                  onChange={e => setStatusDuration(e.target.value)}
                  className="input-field text-sm"
                >
                  {STATUS_DURATION_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                {statusExpiresAt && new Date(statusExpiresAt) > new Date() && (
                  <p className="text-xs text-dark-500 mt-1.5">
                    Status clears in {formatDistanceToNow(new Date(statusExpiresAt))}
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="space-y-4">
              <div className="p-4 bg-dark-800 rounded-xl border border-dark-700">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h4 className="text-sm font-semibold text-dark-200">Two-Factor Authentication</h4>
                    <p className="text-xs text-dark-500 mt-0.5">
                      {totpEnabled ? 'Your account is protected with 2FA.' : 'Add an extra layer of security to your account.'}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                    totpEnabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-dark-700 text-dark-500'
                  }`}>
                    {totpEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>

                {!totpEnabled && !totpSetup && (
                  <button
                    onClick={startTotpSetup}
                    disabled={totpLoading}
                    className="btn-primary text-xs w-full"
                  >
                    {totpLoading ? 'Loading...' : 'Set Up Two-Factor Auth'}
                  </button>
                )}

                {!totpEnabled && totpSetup && (
                  <div className="space-y-4">
                    <p className="text-xs text-dark-400">Scan this QR code with your authenticator app (Google Authenticator, Authy, etc.)</p>
                    <div className="flex justify-center">
                      <img src={totpSetup.qrDataUrl} alt="TOTP QR Code" className="w-40 h-40 rounded-lg bg-white p-1" />
                    </div>
                    <div>
                      <p className="text-xs text-dark-500 mb-1">Or enter the secret manually:</p>
                      <code className="block text-xs text-pulse-300 bg-dark-900 px-3 py-2 rounded-lg font-mono break-all">
                        {totpSetup.secret}
                      </code>
                    </div>
                    <div>
                      <label className="input-label">Enter 6-digit code to confirm</label>
                      <input
                        value={totpCode}
                        onChange={e => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        className="input-field text-center font-mono tracking-widest text-lg"
                        maxLength={6}
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => { setTotpSetup(null); setTotpCode(''); }}
                        className="btn-ghost flex-1 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={enableTotp}
                        disabled={totpLoading || totpCode.length !== 6}
                        className="btn-primary flex-1 text-xs"
                      >
                        {totpLoading ? 'Verifying...' : 'Enable 2FA'}
                      </button>
                    </div>
                  </div>
                )}

                {totpEnabled && (
                  <div className="space-y-3">
                    <p className="text-xs text-dark-500">To disable 2FA, enter a current code from your authenticator app.</p>
                    <input
                      value={totpCode}
                      onChange={e => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit code"
                      className="input-field text-center font-mono tracking-widest text-lg"
                      maxLength={6}
                    />
                    <button
                      onClick={disableTotp}
                      disabled={totpLoading || totpCode.length !== 6}
                      className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-red-500/15 text-red-400 border border-red-500/20 hover:bg-red-500/25 transition-colors disabled:opacity-50"
                    >
                      {totpLoading ? 'Verifying...' : 'Disable 2FA'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'integrations' && (
            <div className="space-y-4">
              <p className="text-xs text-dark-500">Connect third-party services to use them inside Pulse.</p>
              <div className="p-4 bg-dark-800 rounded-xl border border-dark-700">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center text-xl">
                    📹
                  </div>
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold text-dark-200">Zoom</h4>
                    <p className="text-xs text-dark-500">Start instant meetings with <code className="font-mono">/zoom</code></p>
                  </div>
                  {zoomConnected && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                      Connected
                    </span>
                  )}
                </div>

                {zoomConnected ? (
                  <div className="space-y-2">
                    <p className="text-xs text-dark-400">
                      ✓ Connected as <span className="text-dark-200 font-medium">{zoomEmail || 'Zoom User'}</span>
                    </p>
                    <button
                      onClick={disconnectZoom}
                      disabled={zoomLoading}
                      className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                    >
                      {zoomLoading ? 'Disconnecting...' : 'Disconnect Zoom'}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => { window.location.href = '/api/integrations/zoom/connect'; }}
                    className="w-full btn-primary text-xs"
                  >
                    Connect Zoom
                  </button>
                )}
              </div>

              {/* Google Meet */}
              <div className="p-4 bg-dark-800 rounded-xl border border-dark-700">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-xl bg-green-500/15 flex items-center justify-center text-xl">
                    📹
                  </div>
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold text-dark-200">Google Meet</h4>
                    <p className="text-xs text-dark-500">Start instant meetings with <code className="font-mono">/gmeet</code></p>
                  </div>
                  {googleMeetConnected && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                      Connected
                    </span>
                  )}
                </div>

                {googleMeetConnected ? (
                  <div className="space-y-2">
                    <p className="text-xs text-dark-400">
                      ✓ Connected as <span className="text-dark-200 font-medium">{googleMeetEmail || 'Google User'}</span>
                    </p>
                    <button
                      onClick={disconnectGoogleMeet}
                      disabled={googleMeetLoading}
                      className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                    >
                      {googleMeetLoading ? 'Disconnecting...' : 'Disconnect Google Meet'}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => { window.location.href = '/api/integrations/google-meet/connect'; }}
                    className="w-full btn-primary text-xs"
                  >
                    Connect Google Meet
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-4">
              {/* Quiet Hours */}
              <div className="p-4 bg-dark-800 rounded-xl border border-dark-700">
                <h4 className="text-sm font-semibold text-dark-300 mb-3">Quiet Hours</h4>
                <p className="text-xs text-dark-500 mb-3">Suppress notifications during specified hours.</p>

                <label className="flex items-center justify-between cursor-pointer mb-3">
                  <span className="text-sm text-dark-400">Enable Quiet Hours</span>
                  <button
                    type="button"
                    onClick={() => setQuietHoursEnabled(!quietHoursEnabled)}
                    className={`w-9 h-5 rounded-full transition-colors relative ${quietHoursEnabled ? 'bg-pulse-500' : 'bg-dark-700'}`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${quietHoursEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
                  </button>
                </label>

                {quietHoursEnabled && (
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <label className="input-label">Start</label>
                      <input
                        type="time"
                        value={quietHoursStart}
                        onChange={e => setQuietHoursStart(e.target.value)}
                        className="input-field text-sm"
                      />
                    </div>
                    <div>
                      <label className="input-label">End</label>
                      <input
                        type="time"
                        value={quietHoursEnd}
                        onChange={e => setQuietHoursEnd(e.target.value)}
                        className="input-field text-sm"
                      />
                    </div>
                  </div>
                )}

                <button
                  onClick={saveQuietHours}
                  disabled={quietHoursSaving}
                  className="btn-primary text-xs w-full"
                >
                  {quietHoursSaving ? 'Saving...' : 'Save'}
                </button>
              </div>

              {/* Notification Preferences */}
              <div className="p-4 bg-dark-800 rounded-xl border border-dark-700">
                <h4 className="text-sm font-semibold text-dark-300 mb-3">Global Preferences</h4>
                <div className="space-y-3">
                  {[
                    { label: 'Direct messages', default: true },
                    { label: '@mentions', default: true },
                    { label: 'Thread replies', default: true },
                    { label: 'Reactions to my messages', default: false },
                    { label: 'Channel activity', default: false },
                  ].map(pref => (
                    <label key={pref.label} className="flex items-center justify-between cursor-pointer">
                      <span className="text-sm text-dark-400">{pref.label}</span>
                      <div className={`w-9 h-5 rounded-full transition-colors relative ${pref.default ? 'bg-pulse-500' : 'bg-dark-700'}`}>
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${pref.default ? 'translate-x-4' : 'translate-x-0.5'}`} />
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 pb-5 pt-2 flex justify-between items-center border-t border-dark-800">
          <span className="text-xs text-dark-600 capitalize">{user?.role} · {user?.timezone}</span>
          <button
            onClick={onLogout}
            className="text-xs text-red-400 hover:text-red-300 font-medium transition-colors"
          >
            Sign Out
          </button>
        </div>
      </motion.div>
    </div>
  );
}
