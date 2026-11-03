import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '../../stores/authStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import api from '../../services/api';
import toast from 'react-hot-toast';

interface Props {
  onComplete: () => void;
}

const STEPS = [
  { id: 'welcome', title: 'Welcome to Pulse', subtitle: 'Your team communication hub' },
  { id: 'profile', title: 'Set up your profile', subtitle: 'Help your teammates recognize you' },
  { id: 'channels', title: 'Explore channels', subtitle: "Channels are where your team's conversations live" },
  { id: 'done', title: "You're all set!", subtitle: 'Start connecting with your team' },
];

export default function OnboardingWizard({ onComplete }: Props) {
  const { user, setUser } = useAuthStore();
  const { workspace } = useWorkspaceStore();
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [statusEmoji, setStatusEmoji] = useState(user?.status_emoji || '');
  const [statusText, setStatusText] = useState(user?.status_text || '');
  const [saving, setSaving] = useState(false);

  const totalSteps = STEPS.length;
  const current = STEPS[step];
  const isLast = step === totalSteps - 1;

  const saveProfile = async () => {
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      const res = await api.patch('/users/me', {
        display_name: displayName.trim(),
        status_emoji: statusEmoji,
        status_text: statusText,
      });
      if (res.data.data && user) {
        setUser({ ...user, ...res.data.data });
      }
    } catch {
      toast.error('Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleNext = async () => {
    if (current.id === 'profile') await saveProfile();
    if (isLast) {
      await api.patch('/workspaces/me/onboarding').catch(() => {});
      onComplete();
    } else {
      setStep(s => s + 1);
    }
  };

  const STATUS_SUGGESTIONS = [
    { emoji: '💻', text: 'Working remotely' },
    { emoji: '🎯', text: 'Focused' },
    { emoji: '📱', text: 'On mobile' },
    { emoji: '🌴', text: 'On vacation' },
    { emoji: '🤒', text: 'Out sick' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-lg bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Progress bar */}
        <div className="h-1 bg-dark-800">
          <motion.div
            className="h-full bg-pulse-500"
            initial={{ width: 0 }}
            animate={{ width: `${((step + 1) / totalSteps) * 100}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>

        <div className="p-8">
          {/* Step indicator */}
          <div className="flex items-center gap-2 mb-6">
            {STEPS.map((s, i) => (
              <div
                key={s.id}
                className={`h-1.5 rounded-full flex-1 transition-all duration-300 ${
                  i <= step ? 'bg-pulse-500' : 'bg-dark-700'
                }`}
              />
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
            >
              {/* Step: Welcome */}
              {current.id === 'welcome' && (
                <div className="text-center py-4">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-pulse-500 to-violet-600 flex items-center justify-center text-white font-black text-3xl mx-auto mb-4 shadow-lg shadow-pulse-500/25">
                    P
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2">{current.title}</h2>
                  <p className="text-dark-400 mb-2">{current.subtitle}</p>
                  {workspace?.welcome_message && (
                    <div className="mt-4 p-3 bg-dark-800 border border-dark-700 rounded-xl text-sm text-dark-300 text-left">
                      {workspace.welcome_message}
                    </div>
                  )}
                  <p className="text-dark-600 text-sm mt-4">
                    Welcome to <strong className="text-dark-400">{workspace?.name}</strong>. Let's get you set up in a few quick steps.
                  </p>
                </div>
              )}

              {/* Step: Profile */}
              {current.id === 'profile' && (
                <div>
                  <h2 className="text-xl font-bold text-white mb-1">{current.title}</h2>
                  <p className="text-dark-500 text-sm mb-6">{current.subtitle}</p>
                  <div className="space-y-4">
                    <div>
                      <label className="input-label">Display Name *</label>
                      <input
                        value={displayName}
                        onChange={e => setDisplayName(e.target.value)}
                        placeholder="Your name"
                        className="input-field"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="input-label">Status</label>
                      <div className="flex gap-2">
                        <input
                          value={statusEmoji}
                          onChange={e => setStatusEmoji(e.target.value)}
                          placeholder="😊"
                          className="input-field w-16 text-center text-lg"
                          maxLength={2}
                        />
                        <input
                          value={statusText}
                          onChange={e => setStatusText(e.target.value)}
                          placeholder="What are you up to?"
                          className="input-field flex-1"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {STATUS_SUGGESTIONS.map(s => (
                          <button
                            key={s.text}
                            type="button"
                            onClick={() => { setStatusEmoji(s.emoji); setStatusText(s.text); }}
                            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-dark-800 border border-dark-700 text-xs text-dark-400 hover:border-dark-600 hover:text-dark-200 transition-colors"
                          >
                            {s.emoji} {s.text}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step: Channels */}
              {current.id === 'channels' && (
                <div>
                  <h2 className="text-xl font-bold text-white mb-1">{current.title}</h2>
                  <p className="text-dark-500 text-sm mb-6">{current.subtitle}</p>
                  <div className="space-y-2">
                    {[
                      { icon: '#', name: 'general', desc: 'Company-wide announcements and team chat' },
                      { icon: '🔒', name: 'team-name', desc: 'Private team channels for focused work' },
                      { icon: '💬', name: 'Direct Messages', desc: 'One-on-one conversations with teammates' },
                    ].map(item => (
                      <div key={item.name} className="flex items-center gap-3 p-3 bg-dark-800 border border-dark-700 rounded-xl">
                        <div className="w-9 h-9 rounded-lg bg-dark-700 flex items-center justify-center text-dark-400 font-bold flex-shrink-0">
                          {item.icon}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-dark-200">{item.name}</p>
                          <p className="text-xs text-dark-500">{item.desc}</p>
                        </div>
                      </div>
                    ))}
                    <p className="text-xs text-dark-600 pt-1">Use the sidebar to browse and join channels, or create your own.</p>
                  </div>
                </div>
              )}

              {/* Step: Done */}
              {current.id === 'done' && (
                <div className="text-center py-4">
                  <div className="text-5xl mb-4">🎉</div>
                  <h2 className="text-2xl font-bold text-white mb-2">{current.title}</h2>
                  <p className="text-dark-400 mb-6">{current.subtitle}</p>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    {[
                      { icon: '⌘K', label: 'Quick search' },
                      { icon: '?', label: 'Keyboard shortcuts' },
                      { icon: '🎯', label: 'Focus mode' },
                    ].map(tip => (
                      <div key={tip.label} className="bg-dark-800 border border-dark-700 rounded-xl p-3">
                        <p className="text-lg font-mono text-pulse-300 mb-1">{tip.icon}</p>
                        <p className="text-xs text-dark-500">{tip.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Navigation */}
          <div className="flex items-center justify-between mt-8">
            {step > 0 ? (
              <button onClick={() => setStep(s => s - 1)} className="text-sm text-dark-500 hover:text-dark-300 transition-colors">
                ← Back
              </button>
            ) : (
              <button onClick={onComplete} className="text-sm text-dark-600 hover:text-dark-400 transition-colors">
                Skip setup
              </button>
            )}
            <button
              onClick={handleNext}
              disabled={saving || (current.id === 'profile' && !displayName.trim())}
              className="btn-primary px-6"
            >
              {saving ? 'Saving...' : isLast ? 'Start using Pulse' : 'Next →'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
