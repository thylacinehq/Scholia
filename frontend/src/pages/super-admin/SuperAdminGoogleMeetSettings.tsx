import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { superAdminApi } from '../../services/api';

interface GoogleMeetSettings {
  google_meet_client_id: string;
  google_meet_client_secret: string;
}

export default function SuperAdminGoogleMeetSettings() {
  const [settings, setSettings] = useState<GoogleMeetSettings>({ google_meet_client_id: '', google_meet_client_secret: '' });
  const [saving, setSaving] = useState(false);
  const [showSecret, setShowSecret] = useState(false);

  useEffect(() => {
    superAdminApi.get('/platform-settings')
      .then(res => {
        const data = res.data.data as Record<string, string>;
        setSettings({
          google_meet_client_id: data?.google_meet_client_id ?? '',
          google_meet_client_secret: data?.google_meet_client_secret ?? '',
        });
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await superAdminApi.patch('/platform-settings', {
        google_meet_client_id: settings.google_meet_client_id,
        google_meet_client_secret: settings.google_meet_client_secret,
      });
      toast.success('Google Meet settings saved');
    } catch {
      toast.error('Failed to save Google Meet settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-green-500/15 flex items-center justify-center text-2xl">
            📹
          </div>
          <div>
            <h1 className="text-2xl font-black text-dark-900 dark:text-white">Google Meet Integration</h1>
            <p className="text-dark-500 text-sm">Configure Google OAuth credentials for the platform</p>
          </div>
        </div>
      </div>

      <motion.form
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleSave}
        className="bg-white dark:bg-dark-900 border border-dark-100 dark:border-dark-800 rounded-2xl p-6 space-y-5"
      >
        <div className="p-4 bg-green-500/5 border border-green-500/15 rounded-xl">
          <p className="text-xs text-dark-500 leading-relaxed">
            Create a Google OAuth app at{' '}
            <a
              href="https://console.cloud.google.com/apis/credentials"
              target="_blank"
              rel="noopener noreferrer"
              className="text-green-400 hover:underline"
            >
              console.cloud.google.com
            </a>
            . Enable the <strong className="text-dark-400">Google Meet API</strong> and set the redirect URL to{' '}
            <code className="font-mono bg-dark-800 px-1.5 py-0.5 rounded text-xs text-pulse-300">
              http://localhost:9900/api/integrations/google-meet/callback
            </code>
            . Then paste your Client ID and Client Secret below.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-dark-500 uppercase tracking-wider mb-1.5">
            Google Client ID
          </label>
          <input
            type="text"
            value={settings.google_meet_client_id}
            onChange={e => setSettings(s => ({ ...s, google_meet_client_id: e.target.value }))}
            placeholder="e.g. 123456789-abc.apps.googleusercontent.com"
            className="w-full bg-dark-950 border border-dark-700 rounded-xl px-4 py-2.5 text-sm text-dark-200 focus:outline-none focus:ring-2 focus:ring-pulse-500/40 font-mono"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-dark-500 uppercase tracking-wider mb-1.5">
            Google Client Secret
          </label>
          <div className="relative">
            <input
              type={showSecret ? 'text' : 'password'}
              value={settings.google_meet_client_secret}
              onChange={e => setSettings(s => ({ ...s, google_meet_client_secret: e.target.value }))}
              placeholder="Your Google Client Secret"
              className="w-full bg-dark-950 border border-dark-700 rounded-xl px-4 py-2.5 pr-12 text-sm text-dark-200 focus:outline-none focus:ring-2 focus:ring-pulse-500/40 font-mono"
            />
            <button
              type="button"
              onClick={() => setShowSecret(v => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-500 hover:text-dark-300 text-xs font-medium"
            >
              {showSecret ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-xl bg-pulse-500 hover:bg-pulse-600 text-white text-sm font-semibold transition-colors disabled:opacity-50">
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </motion.form>

      <div className="mt-6 p-4 bg-dark-900 border border-dark-800 rounded-xl">
        <h3 className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-2">How it works</h3>
        <ul className="space-y-1.5 text-xs text-dark-500">
          <li>1. A user opens <strong className="text-dark-400">Profile → Integrations</strong> and clicks "Connect Google Meet"</li>
          <li>2. They are redirected to Google to authorize the app</li>
          <li>3. After authorization, they can use <code className="font-mono bg-dark-800 px-1 rounded">/gmeet [topic]</code> in any channel</li>
          <li>4. This instantly creates a Google Meet and posts the link to the channel</li>
        </ul>
      </div>
    </div>
  );
}
