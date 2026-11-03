import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { superAdminApi } from '../../services/api';

type Provider = 'gmail_oauth2' | 'smtp';

interface Settings {
  provider: Provider;
  gmail_address?: string; gmail_app_password?: string;
  oauth_client_id?: string; oauth_client_secret?: string;
  oauth_refresh_token?: string; oauth_redirect_uri?: string;
  smtp_host?: string; smtp_port?: number; smtp_username?: string;
  smtp_password?: string; smtp_encryption?: string;
  from_name?: string; from_email?: string;
  is_enabled?: boolean;
}

const defaultSettings: Settings = {
  provider: 'gmail_oauth2',
  smtp_port: 587,
  smtp_encryption: 'TLS',
  from_name: 'Pulse',
  is_enabled: false,
};

export default function SuperAdminEmailSettings() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [saving, setSaving] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testing, setTesting] = useState(false);
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});

  useEffect(() => {
    superAdminApi.get('/email-settings')
      .then(res => { if (res.data.data) setSettings({ ...defaultSettings, ...res.data.data }); })
      .catch(console.error);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await superAdminApi.put('/email-settings', settings);
      toast.success('Email settings saved');
    } catch {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!testEmail) { toast.error('Enter a test email address'); return; }
    setTesting(true);
    try {
      await superAdminApi.post('/email-settings/test', { to_email: testEmail });
      toast.success('Test email sent!');
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to send test email');
    } finally {
      setTesting(false);
    }
  };

  const toggleSecret = (key: string) => setShowSecrets(s => ({ ...s, [key]: !s[key] }));

  const update = (key: keyof Settings, value: unknown) =>
    setSettings(s => ({ ...s, [key]: value }));

  return (
    <div className="p-8 max-w-3xl">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-black text-dark-900 dark:text-white">Email Settings</h1>
        <p className="text-dark-500 text-sm mt-1">Configure the email provider for system notifications and welcome emails</p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Provider Selection */}
        <div className="bg-white dark:bg-dark-900 border border-dark-200 dark:border-dark-800 rounded-xl p-6">
          <h2 className="font-bold text-dark-900 dark:text-white mb-4">Email Provider</h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: 'gmail_oauth2', title: 'Gmail OAuth2', desc: 'Recommended — uses Google OAuth2 for secure sending', icon: '🔐' },
              { id: 'smtp', title: 'SMTP Server', desc: 'Works with any mail provider (Gmail, SendGrid, etc.)', icon: '📧' },
            ].map((p) => (
              <label
                key={p.id}
                className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  settings.provider === p.id
                    ? 'border-pulse-500 bg-pulse-500/5'
                    : 'border-dark-200 dark:border-dark-700 hover:border-dark-400 dark:hover:border-dark-600'
                }`}
              >
                <input type="radio" name="provider" value={p.id} checked={settings.provider === p.id as Provider}
                  onChange={() => update('provider', p.id)} className="mt-0.5 accent-pulse-500" />
                <div>
                  <div className="font-semibold text-sm text-dark-900 dark:text-white">{p.title}</div>
                  <div className="text-xs text-dark-500 mt-0.5">{p.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Gmail OAuth2 Config */}
        {settings.provider === 'gmail_oauth2' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white dark:bg-dark-900 border border-dark-200 dark:border-dark-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="font-bold text-dark-900 dark:text-white">Gmail OAuth2 Configuration</h2>
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg text-xs text-amber-600 dark:text-amber-400">
              You need a Google Cloud Project with Gmail API enabled. Get credentials from{' '}
              <strong>Google Cloud Console → APIs & Services → Credentials</strong>.
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="input-label">Gmail Address</label>
                <input value={settings.gmail_address || ''} onChange={e => update('gmail_address', e.target.value)}
                  placeholder="youremail@gmail.com" className="input-field" />
              </div>
              <div>
                <label className="input-label">App Password</label>
                <div className="relative">
                  <input type={showSecrets.app_password ? 'text' : 'password'}
                    value={settings.gmail_app_password || ''}
                    onChange={e => update('gmail_app_password', e.target.value)}
                    placeholder="••••••••••••••••" className="input-field pr-9" />
                  <button type="button" onClick={() => toggleSecret('app_password')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500">👁️</button>
                </div>
              </div>
              <div>
                <label className="input-label">OAuth Client ID</label>
                <input value={settings.oauth_client_id || ''}
                  onChange={e => update('oauth_client_id', e.target.value)}
                  placeholder="xxxxx.apps.googleusercontent.com" className="input-field" />
              </div>
              <div>
                <label className="input-label">OAuth Client Secret</label>
                <div className="relative">
                  <input type={showSecrets.client_secret ? 'text' : 'password'}
                    value={settings.oauth_client_secret || ''}
                    onChange={e => update('oauth_client_secret', e.target.value)}
                    placeholder="GOCSPX-..." className="input-field pr-9" />
                  <button type="button" onClick={() => toggleSecret('client_secret')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500">👁️</button>
                </div>
              </div>
              <div>
                <label className="input-label">Refresh Token</label>
                <div className="relative">
                  <input type={showSecrets.refresh_token ? 'text' : 'password'}
                    value={settings.oauth_refresh_token || ''}
                    onChange={e => update('oauth_refresh_token', e.target.value)}
                    placeholder="1//0e..." className="input-field pr-9" />
                  <button type="button" onClick={() => toggleSecret('refresh_token')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500">👁️</button>
                </div>
              </div>
              <div>
                <label className="input-label">Redirect URI</label>
                <input value={settings.oauth_redirect_uri || 'http://localhost:9900/auth/google/callback'}
                  onChange={e => update('oauth_redirect_uri', e.target.value)}
                  className="input-field" />
              </div>
            </div>
          </motion.div>
        )}

        {/* SMTP Config */}
        {settings.provider === 'smtp' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white dark:bg-dark-900 border border-dark-200 dark:border-dark-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="font-bold text-dark-900 dark:text-white">SMTP Configuration</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="input-label">SMTP Host</label>
                <input value={settings.smtp_host || ''}
                  onChange={e => update('smtp_host', e.target.value)}
                  placeholder="smtp.gmail.com" className="input-field" />
              </div>
              <div>
                <label className="input-label">Port</label>
                <input type="number" value={settings.smtp_port || 587}
                  onChange={e => update('smtp_port', parseInt(e.target.value))}
                  className="input-field" />
              </div>
              <div>
                <label className="input-label">Username</label>
                <input value={settings.smtp_username || ''}
                  onChange={e => update('smtp_username', e.target.value)}
                  placeholder="admin@yourcompany.com" className="input-field" />
              </div>
              <div>
                <label className="input-label">Password</label>
                <div className="relative">
                  <input type={showSecrets.smtp_pass ? 'text' : 'password'}
                    value={settings.smtp_password || ''}
                    onChange={e => update('smtp_password', e.target.value)}
                    placeholder="Password" className="input-field pr-9" />
                  <button type="button" onClick={() => toggleSecret('smtp_pass')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500">👁️</button>
                </div>
              </div>
              <div className="col-span-2">
                <label className="input-label">Encryption</label>
                <select value={settings.smtp_encryption || 'TLS'}
                  onChange={e => update('smtp_encryption', e.target.value)}
                  className="input-field">
                  <option value="TLS">TLS (STARTTLS) — Port 587</option>
                  <option value="SSL">SSL — Port 465</option>
                  <option value="NONE">None — Port 25</option>
                </select>
              </div>
            </div>
          </motion.div>
        )}

        {/* Sender Details */}
        <div className="bg-white dark:bg-dark-900 border border-dark-200 dark:border-dark-800 rounded-xl p-6 space-y-4">
          <h2 className="font-bold text-dark-900 dark:text-white">Sender Details</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="input-label">From Name</label>
              <input value={settings.from_name || ''}
                onChange={e => update('from_name', e.target.value)}
                placeholder="Pulse" className="input-field" />
            </div>
            <div>
              <label className="input-label">From Email</label>
              <input type="email" value={settings.from_email || ''}
                onChange={e => update('from_email', e.target.value)}
                placeholder="noreply@yourcompany.com" className="input-field" />
            </div>
          </div>
          <div className="flex items-center justify-between py-3 border-t border-dark-200 dark:border-dark-800 mt-2">
            <div>
              <div className="text-sm font-semibold text-dark-900 dark:text-white">Enable Email Sending</div>
              <div className="text-xs text-dark-500">When disabled, welcome emails and notifications are silently skipped</div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" checked={settings.is_enabled || false}
                onChange={e => update('is_enabled', e.target.checked)} className="sr-only peer" />
              <div className="w-11 h-6 bg-dark-700 peer-focus:ring-2 peer-focus:ring-pulse-500 rounded-full peer
                peer-checked:after:translate-x-full peer-checked:bg-pulse-500
                after:content-[''] after:absolute after:top-0.5 after:left-0.5
                after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all" />
            </label>
          </div>
        </div>

        {/* Test Email */}
        <div className="bg-white dark:bg-dark-900 border border-dark-200 dark:border-dark-800 rounded-xl p-6">
          <h2 className="font-bold text-dark-900 dark:text-white mb-3">Send Test Email</h2>
          <div className="flex gap-3">
            <input value={testEmail} onChange={e => setTestEmail(e.target.value)}
              type="email" placeholder="test@example.com" className="input-field flex-1" />
            <button type="button" onClick={handleTest} disabled={testing} className="btn-secondary px-5 shrink-0">
              {testing ? 'Sending...' : '▶ Send Test Email'}
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary px-8 py-3">
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
