import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import api from '../../services/api';
import toast from 'react-hot-toast';
import AutomationsPanel from '../automations/AutomationsPanel';

interface CustomEmoji {
  name: string;
  storage_url: string;
  created_by_name?: string;
}

interface InviteLink {
  id: string;
  token: string;
  label?: string;
  expires_at?: string;
  max_uses?: number;
  use_count: number;
  created_by_name: string;
  created_at: string;
}

interface Member {
  id: string;
  email: string;
  display_name: string;
  first_name?: string;
  last_name?: string;
  role: string;
  presence: string;
  status_emoji?: string;
  last_active_at?: string;
}

interface InviteForm {
  email: string;
  first_name: string;
  last_name: string;
  role: string;
}

const PRESENCE_COLORS: Record<string, string> = {
  online: 'bg-emerald-400',
  away: 'bg-amber-400',
  dnd: 'bg-red-500',
  offline: 'bg-dark-600',
};

interface Props {
  onClose: () => void;
}

export default function WorkspaceSettingsModal({ onClose }: Props) {
  const { user } = useAuthStore();
  const { workspace, setWorkspace } = useWorkspaceStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'members' | 'invite' | 'overview' | 'integrations' | 'links' | 'branding' | 'automations'>('overview');
  const [members, setMembers] = useState<Member[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [form, setForm] = useState<InviteForm>({ email: '', first_name: '', last_name: '', role: 'member' });
  const [search, setSearch] = useState('');

  // Invite links state
  const [inviteLinks, setInviteLinks] = useState<InviteLink[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [creatingLink, setCreatingLink] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkExpiry, setLinkExpiry] = useState('7d');
  const [linkMaxUses, setLinkMaxUses] = useState('');
  const [showLinkForm, setShowLinkForm] = useState(false);

  const isAdmin = ['admin', 'owner'].includes(user?.role || '');

  // Branding state
  const [brandingName, setBrandingName] = useState(workspace?.name || '');
  const [brandingIconUrl, setBrandingIconUrl] = useState(workspace?.icon_url || '');
  const [brandingWelcome, setBrandingWelcome] = useState(workspace?.welcome_message || '');
  const [savingBranding, setSavingBranding] = useState(false);
  const [customEmojis, setCustomEmojis] = useState<CustomEmoji[]>([]);
  const [loadingEmojis, setLoadingEmojis] = useState(false);
  const [emojiName, setEmojiName] = useState('');
  const [uploadingEmoji, setUploadingEmoji] = useState(false);
  const emojiFileRef = useRef<HTMLInputElement>(null);

  const loadLinks = useCallback(async () => {
    if (!workspace?.id) return;
    setLoadingLinks(true);
    try {
      const res = await api.get(`/workspaces/${workspace.id}/invites`);
      setInviteLinks(res.data.data || []);
    } catch { /* ignore */ }
    finally { setLoadingLinks(false); }
  }, [workspace?.id]);

  const loadEmojis = useCallback(async () => {
    setLoadingEmojis(true);
    try {
      const res = await api.get('/emojis');
      setCustomEmojis(res.data.data || []);
    } catch { /* ignore */ }
    finally { setLoadingEmojis(false); }
  }, []);

  useEffect(() => {
    if (tab === 'members') loadMembers();
    if (tab === 'links') loadLinks();
    if (tab === 'branding') loadEmojis();
  }, [tab, loadLinks, loadEmojis]);

  const saveBranding = async () => {
    if (!workspace?.id) return;
    setSavingBranding(true);
    try {
      const res = await api.patch(`/workspaces/${workspace.id}`, {
        name: brandingName.trim() || undefined,
        icon_url: brandingIconUrl.trim() || undefined,
        welcome_message: brandingWelcome.trim() || undefined,
      });
      setWorkspace(res.data.data);
      toast.success('Workspace updated');
    } catch {
      toast.error('Failed to save branding');
    } finally {
      setSavingBranding(false);
    }
  };

  const uploadEmoji = async () => {
    const file = emojiFileRef.current?.files?.[0];
    if (!file || !emojiName.trim()) return;
    setUploadingEmoji(true);
    try {
      const fd = new FormData();
      fd.append('emoji', file);
      fd.append('name', emojiName.trim().toLowerCase().replace(/\s+/g, '_'));
      await api.post('/emojis', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(`Emoji :${emojiName}: added`);
      setEmojiName('');
      if (emojiFileRef.current) emojiFileRef.current.value = '';
      loadEmojis();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Upload failed');
    } finally {
      setUploadingEmoji(false);
    }
  };

  const deleteEmoji = async (name: string) => {
    try {
      await api.delete(`/emojis/${name}`);
      setCustomEmojis(e => e.filter(x => x.name !== name));
      toast.success('Emoji removed');
    } catch {
      toast.error('Failed to remove emoji');
    }
  };

  const loadMembers = async () => {
    setLoadingMembers(true);
    try {
      const res = await api.get('/users');
      setMembers(res.data.data || []);
    } catch { /* ignore */ }
    finally { setLoadingMembers(false); }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email || !form.first_name || !form.last_name) return;
    setInviting(true);
    try {
      await api.post('/users/invite', form);
      toast.success(`Invitation sent to ${form.email}`);
      setForm({ email: '', first_name: '', last_name: '', role: 'member' });
      setTab('members');
      loadMembers();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to send invite');
    } finally {
      setInviting(false);
    }
  };

  const filteredMembers = members.filter(m =>
    m.display_name.toLowerCase().includes(search.toLowerCase()) ||
    m.email.toLowerCase().includes(search.toLowerCase())
  );

  const createInviteLink = async () => {
    if (!workspace?.id) return;
    setCreatingLink(true);
    try {
      await api.post(`/workspaces/${workspace.id}/invites`, {
        label: linkLabel || undefined,
        expiresIn: linkExpiry,
        maxUses: linkMaxUses ? parseInt(linkMaxUses) : undefined,
      });
      toast.success('Invite link created');
      setLinkLabel('');
      setLinkExpiry('7d');
      setLinkMaxUses('');
      setShowLinkForm(false);
      loadLinks();
    } catch {
      toast.error('Failed to create invite link');
    } finally {
      setCreatingLink(false);
    }
  };

  const revokeInviteLink = async (inviteId: string) => {
    if (!workspace?.id) return;
    try {
      await api.delete(`/workspaces/${workspace.id}/invites/${inviteId}`);
      setInviteLinks(links => links.filter(l => l.id !== inviteId));
      toast.success('Invite link revoked');
    } catch {
      toast.error('Failed to revoke link');
    }
  };

  const copyLink = (token: string) => {
    const url = `${window.location.origin}/join/${token}`;
    navigator.clipboard.writeText(url);
    toast.success('Link copied to clipboard');
  };

  const TABS = [
    { key: 'overview', label: 'Overview', icon: '🏠' },
    { key: 'members', label: 'Members', icon: '👥' },
    ...(isAdmin ? [{ key: 'invite', label: 'Invite', icon: '✉' }] : []),
    ...(isAdmin ? [{ key: 'links', label: 'Invite Links', icon: '🔗' }] : []),
    ...(isAdmin ? [{ key: 'branding', label: 'Branding', icon: '🎨' }] : []),
    ...(isAdmin ? [{ key: 'automations', label: 'Automations', icon: '⚡' }] : []),
    ...(isAdmin ? [{ key: 'integrations', label: 'Integrations', icon: '⚙️' }] : []),
  ];

  return (
    <div className="fixed inset-0 z-50"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.15 }}
        className="bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{ position: 'fixed', top: '5vh', left: '5vw', width: '90vw', height: '90vh', zIndex: 51 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-pulse-500/40 to-violet-600/40 flex items-center justify-center text-sm font-black text-white">
              {workspace?.name?.[0]?.toUpperCase() || 'W'}
            </div>
            <div>
              <h2 className="font-bold text-dark-100 text-base leading-tight">{workspace?.name}</h2>
              <p className="text-xs text-dark-500 capitalize">{workspace?.plan} plan · {members.length || '...'} members</p>
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body: sidebar nav + content */}
        <div className="flex flex-1 min-h-0">
          {/* Left nav */}
          <div className="w-56 flex-shrink-0 border-r border-dark-800 bg-dark-950/40 p-3 flex flex-col gap-0.5 overflow-y-auto">
            {TABS.map(t => (
              <button
                key={t.key}
                onClick={() => setTab(t.key as typeof tab)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  tab === t.key
                    ? 'bg-pulse-500/15 text-pulse-300 border border-pulse-500/20'
                    : 'text-dark-500 hover:text-dark-200 hover:bg-dark-800'
                }`}
              >
                <span className="text-base w-5 text-center">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>

          {/* Right content */}
          <div className="flex-1 overflow-y-auto">
          {tab === 'overview' && (
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: 'Workspace', value: workspace?.name, icon: '🏢' },
                  { label: 'Your Role', value: user?.role, icon: '👤' },
                  { label: 'Plan', value: workspace?.plan, icon: '⭐' },
                  { label: 'Created', value: workspace?.created_at ? new Date(workspace.created_at).toLocaleDateString() : 'N/A', icon: '📅' },
                ].map(item => (
                  <div key={item.label} className="bg-dark-800 border border-dark-700 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-lg">{item.icon}</span>
                      <span className="text-xs font-semibold text-dark-500 uppercase tracking-wider">{item.label}</span>
                    </div>
                    <p className="text-sm font-bold text-dark-200 capitalize">{item.value || '—'}</p>
                  </div>
                ))}
              </div>

              <div className="p-4 bg-gradient-to-r from-pulse-500/10 to-violet-500/5 border border-pulse-500/20 rounded-xl">
                <h3 className="font-semibold text-dark-200 text-sm mb-1">Workspace Features</h3>
                <div className="grid grid-cols-2 gap-2 mt-3">
                  {[
                    { feature: 'Real-time messaging', available: true },
                    { feature: 'File uploads', available: true },
                    { feature: 'Thread replies', available: true },
                    { feature: 'Message search', available: true },
                    { feature: 'Focus mode + AI catchup', available: true },
                    { feature: 'Audio/Video huddles', available: true },
                    { feature: 'Screen sharing', available: true },
                    { feature: 'Webhooks & bots', available: true },
                  ].map(f => (
                    <div key={f.feature} className="flex items-center gap-2 text-xs">
                      <span className={f.available ? 'text-emerald-400' : 'text-dark-700'}>
                        {f.available ? '✓' : '○'}
                      </span>
                      <span className={f.available ? 'text-dark-400' : 'text-dark-700'}>{f.feature}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'members' && (
            <div className="p-6">
              <div className="mb-4">
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search members..."
                  className="input-field text-sm"
                />
              </div>
              {loadingMembers ? (
                <div className="text-center py-8 text-dark-600 text-sm">Loading members...</div>
              ) : (
                <div className="space-y-2">
                  {filteredMembers.map(m => (
                    <div key={m.id} className="flex items-center gap-3 p-3 bg-dark-800 rounded-xl border border-dark-800 hover:border-dark-700 transition-colors">
                      <div className="relative">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-pulse-500/40 to-violet-600/40 flex items-center justify-center text-sm font-bold text-white">
                          {m.display_name[0]?.toUpperCase()}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-dark-800 ${PRESENCE_COLORS[m.presence] || 'bg-dark-600'}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-dark-200">{m.display_name}</span>
                          {m.id === user?.id && (
                            <span className="text-[10px] bg-dark-700 text-dark-500 px-1.5 py-0.5 rounded-full">you</span>
                          )}
                        </div>
                        <p className="text-xs text-dark-500">{m.email}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-medium capitalize px-2 py-0.5 rounded-full border ${
                          m.role === 'owner' ? 'text-amber-300 bg-amber-500/10 border-amber-500/20' :
                          m.role === 'admin' ? 'text-pulse-300 bg-pulse-500/10 border-pulse-500/20' :
                          'text-dark-500 bg-dark-800 border-dark-700'
                        }`}>{m.role}</span>
                      </div>
                    </div>
                  ))}
                  {filteredMembers.length === 0 && (
                    <div className="text-center py-8 text-dark-600 text-sm">No members found</div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'links' && isAdmin && (
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-dark-400">Share these links to let people join your workspace directly.</p>
                <button
                  onClick={() => setShowLinkForm(f => !f)}
                  className="btn-primary text-xs px-3 py-1.5"
                >
                  + New link
                </button>
              </div>

              {showLinkForm && (
                <div className="bg-dark-800 border border-dark-700 rounded-xl p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-dark-200">Create invite link</h3>
                  <div>
                    <label className="input-label">Label (optional)</label>
                    <input
                      value={linkLabel}
                      onChange={e => setLinkLabel(e.target.value)}
                      placeholder="e.g. Team onboarding"
                      className="input-field text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="input-label">Expires</label>
                      <select value={linkExpiry} onChange={e => setLinkExpiry(e.target.value)} className="input-field text-sm">
                        <option value="1d">1 day</option>
                        <option value="7d">7 days</option>
                        <option value="30d">30 days</option>
                        <option value="never">Never</option>
                      </select>
                    </div>
                    <div>
                      <label className="input-label">Max uses</label>
                      <input
                        type="number"
                        value={linkMaxUses}
                        onChange={e => setLinkMaxUses(e.target.value)}
                        placeholder="Unlimited"
                        min="1"
                        className="input-field text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={createInviteLink} disabled={creatingLink} className="btn-primary text-sm flex-1">
                      {creatingLink ? 'Creating...' : 'Create link'}
                    </button>
                    <button onClick={() => setShowLinkForm(false)} className="btn-secondary text-sm px-3">
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {loadingLinks ? (
                <div className="text-center py-6 text-dark-600 text-sm">Loading...</div>
              ) : inviteLinks.length === 0 ? (
                <div className="text-center py-8 text-dark-700 text-sm">
                  No active invite links. Create one above.
                </div>
              ) : (
                <div className="space-y-2">
                  {inviteLinks.map(link => (
                    <div key={link.id} className="bg-dark-800 border border-dark-700 rounded-xl p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          {link.label && (
                            <p className="text-sm font-semibold text-dark-200 mb-0.5">{link.label}</p>
                          )}
                          <code className="text-xs text-pulse-400 bg-dark-900 px-2 py-0.5 rounded font-mono block truncate">
                            {window.location.origin}/join/{link.token}
                          </code>
                          <div className="flex items-center gap-3 mt-1.5 text-[11px] text-dark-600">
                            <span>{link.use_count}{link.max_uses ? `/${link.max_uses}` : ''} uses</span>
                            {link.expires_at ? (
                              <span>Expires {new Date(link.expires_at).toLocaleDateString()}</span>
                            ) : (
                              <span>No expiry</span>
                            )}
                            <span>Created by {link.created_by_name}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button
                            onClick={() => copyLink(link.token)}
                            className="p-1.5 rounded-lg text-dark-500 hover:text-dark-200 hover:bg-dark-700 transition-colors"
                            title="Copy link"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => revokeInviteLink(link.id)}
                            className="p-1.5 rounded-lg text-dark-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                            title="Revoke link"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'branding' && isAdmin && (
            <div className="p-6 space-y-6">
              {/* Workspace info */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-dark-300">Workspace Identity</h3>
                <div>
                  <label className="input-label">Workspace Name</label>
                  <input
                    value={brandingName}
                    onChange={e => setBrandingName(e.target.value)}
                    className="input-field"
                    placeholder="Your workspace name"
                  />
                </div>
                <div>
                  <label className="input-label">Icon URL</label>
                  <div className="flex gap-3 items-start">
                    {brandingIconUrl && (
                      <img src={brandingIconUrl} alt="icon" className="w-10 h-10 rounded-xl object-cover border border-dark-700" />
                    )}
                    <input
                      value={brandingIconUrl}
                      onChange={e => setBrandingIconUrl(e.target.value)}
                      className="input-field flex-1"
                      placeholder="https://example.com/icon.png"
                    />
                  </div>
                </div>
                <div>
                  <label className="input-label">Welcome Message</label>
                  <textarea
                    value={brandingWelcome}
                    onChange={e => setBrandingWelcome(e.target.value)}
                    className="input-field resize-none"
                    rows={3}
                    placeholder="Shown to new members during onboarding..."
                    maxLength={500}
                  />
                  <p className="text-xs text-dark-700 mt-1">{brandingWelcome.length}/500</p>
                </div>
                <button onClick={saveBranding} disabled={savingBranding} className="btn-primary text-sm">
                  {savingBranding ? 'Saving...' : 'Save Changes'}
                </button>
              </div>

              {/* Custom Emoji */}
              <div className="border-t border-dark-800 pt-6 space-y-4">
                <h3 className="text-sm font-semibold text-dark-300">Custom Workspace Emoji</h3>
                <div className="bg-dark-800 border border-dark-700 rounded-xl p-4 space-y-3">
                  <h4 className="text-xs font-semibold text-dark-400">Upload New Emoji</h4>
                  <div className="flex gap-2 items-end">
                    <div className="flex-1">
                      <label className="input-label">Name</label>
                      <input
                        value={emojiName}
                        onChange={e => setEmojiName(e.target.value.replace(/\s+/g, '_').toLowerCase())}
                        placeholder="emoji_name"
                        className="input-field font-mono"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="input-label">Image (PNG/GIF/WebP, max 512KB)</label>
                      <input
                        type="file"
                        ref={emojiFileRef}
                        accept="image/png,image/gif,image/webp,image/jpeg"
                        className="input-field text-xs file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:bg-dark-700 file:text-dark-300 cursor-pointer"
                      />
                    </div>
                    <button
                      onClick={uploadEmoji}
                      disabled={uploadingEmoji || !emojiName.trim()}
                      className="btn-primary text-xs px-3 py-2 whitespace-nowrap"
                    >
                      {uploadingEmoji ? 'Uploading...' : 'Upload'}
                    </button>
                  </div>
                </div>

                {loadingEmojis ? (
                  <div className="text-center py-4 text-dark-600 text-sm">Loading...</div>
                ) : customEmojis.length === 0 ? (
                  <div className="text-center py-6 text-dark-700 text-sm">No custom emojis yet.</div>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {customEmojis.map(ce => (
                      <div key={ce.name} className="group relative flex flex-col items-center p-3 bg-dark-800 border border-dark-700 rounded-xl hover:border-dark-600 transition-colors">
                        <img src={ce.storage_url} alt={ce.name} className="w-10 h-10 object-contain mb-1.5" />
                        <span className="text-[10px] text-dark-500 font-mono truncate w-full text-center">:{ce.name}:</span>
                        <button
                          onClick={() => deleteEmoji(ce.name)}
                          className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-red-500/15 text-red-400 text-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center hover:bg-red-500/25"
                          title="Remove"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'automations' && isAdmin && (
            <AutomationsPanel />
          )}

          {tab === 'integrations' && isAdmin && (
            <div className="p-6 space-y-4">
              <p className="text-sm text-dark-400">
                Connect Pulse to external services using outgoing webhooks or use bot tokens to post messages programmatically.
              </p>
              <div className="grid grid-cols-1 gap-4">
                <div className="bg-dark-800 border border-dark-700 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-pulse-500/15 flex items-center justify-center text-xl">🔗</div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Outgoing Webhooks</h3>
                      <p className="text-xs text-dark-500">Receive real-time event notifications in your app</p>
                    </div>
                  </div>
                  <button
                    onClick={() => { onClose(); navigate('/app/integrations'); }}
                    className="btn-primary w-full text-sm"
                  >
                    Manage Webhooks
                  </button>
                </div>
                <div className="bg-dark-800 border border-dark-700 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-violet-500/15 flex items-center justify-center text-xl">🤖</div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Bot Tokens</h3>
                      <p className="text-xs text-dark-500">Let external apps post messages to channels</p>
                    </div>
                  </div>
                  <button
                    onClick={() => { onClose(); navigate('/app/integrations?tab=bots'); }}
                    className="btn-primary w-full text-sm"
                  >
                    Manage Bot Tokens
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'invite' && isAdmin && (
            <div className="p-8">
              <div className="max-w-3xl">
                <div className="mb-6">
                  <h3 className="text-base font-bold text-dark-100 mb-1">Invite a team member</h3>
                  <p className="text-sm text-dark-500">
                    Add someone to your workspace. They'll get an email to set their password and get started.
                  </p>
                </div>
                <form onSubmit={handleInvite} className="space-y-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="input-label">First Name *</label>
                      <input
                        value={form.first_name}
                        onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))}
                        className="input-field"
                        placeholder="Jane"
                        required
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="input-label">Last Name *</label>
                      <input
                        value={form.last_name}
                        onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))}
                        className="input-field"
                        placeholder="Smith"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="input-label">Work Email *</label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                      className="input-field"
                      placeholder="jane@company.com"
                      required
                    />
                  </div>

                  <div>
                    <label className="input-label mb-2">Role</label>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { value: 'member', label: 'Member', desc: 'Can read and post in channels they join', icon: '👤' },
                        { value: 'admin', label: 'Admin', desc: 'Can manage channels, members & settings', icon: '⚡' },
                        { value: 'guest', label: 'Guest', desc: 'Limited access to specific channels only', icon: '👁' },
                      ].map(r => (
                        <button
                          key={r.value}
                          type="button"
                          onClick={() => setForm(f => ({ ...f, role: r.value }))}
                          className={`flex flex-col items-start gap-1.5 p-4 rounded-xl border text-left transition-all ${
                            form.role === r.value
                              ? 'bg-pulse-500/10 border-pulse-500/40 text-dark-100'
                              : 'bg-dark-800 border-dark-700 text-dark-400 hover:border-dark-600 hover:text-dark-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 w-full">
                            <span className="text-base">{r.icon}</span>
                            <span className="text-sm font-semibold">{r.label}</span>
                            {form.role === r.value && (
                              <svg className="w-3.5 h-3.5 text-pulse-400 ml-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </div>
                          <p className="text-xs text-dark-500 leading-relaxed">{r.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-dark-800">
                    <p className="text-xs text-dark-600">
                      An activation email will be sent to the address above.
                    </p>
                    <button
                      type="submit"
                      disabled={inviting || !form.email || !form.first_name || !form.last_name}
                      className="btn-primary px-8 py-2.5 text-sm font-semibold"
                    >
                      {inviting ? (
                        <span className="flex items-center gap-2">
                          <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                          </svg>
                          Sending...
                        </span>
                      ) : 'Send Invitation →'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
          </div>{/* end right content */}
        </div>{/* end body */}
      </motion.div>
    </div>
  );
}
