import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { useChannelStore, Channel } from '../../stores/channelStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useAuthStore } from '../../stores/authStore';
import { useProjectStore } from '../../stores/projectStore';
import api from '../../services/api';
import toast from 'react-hot-toast';
import WorkspaceSettingsModal from '../workspace/WorkspaceSettingsModal';
import ChannelBrowser from '../channel/ChannelBrowser';
import { ChannelSkeletonGroup } from '../common/Skeleton';

interface Section {
  id: string;
  name: string;
  channel_ids: string[];
  is_collapsed: boolean;
  position: number;
}

const PRESENCE_DOT: Record<string, string> = {
  online: 'bg-emerald-400',
  away: 'bg-amber-400',
  dnd: 'bg-red-500',
  offline: 'bg-dark-600',
};

function ChannelItem({ channel, isActive, onClick }: {
  channel: Channel; isActive: boolean; onClick: () => void;
}) {
  const isUnread = channel.unread_count > 0;

  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-all duration-100 group
        ${isActive
          ? 'bg-dark-800 text-white'
          : isUnread
            ? 'text-white hover:bg-dark-800/60'
            : 'text-dark-500 hover:text-dark-200 hover:bg-dark-800/40'
        }`}
    >
      {channel.type === 'public' && (
        <span className={`text-base leading-none ${isActive ? 'text-dark-300' : 'text-dark-600 group-hover:text-dark-400'}`}>#</span>
      )}
      {channel.type === 'private' && (
        <span className="text-xs text-dark-600">🔒</span>
      )}
      {channel.type === 'dm' && (
        <div className="relative w-5 h-5 flex-shrink-0">
          <div className="w-full h-full rounded-full bg-dark-700 flex items-center justify-center text-[10px] font-bold text-dark-400">
            {(channel.display_name || channel.name || 'D')[0]?.toUpperCase()}
          </div>
        </div>
      )}
      <span className={`flex-1 text-left truncate text-sm ${isUnread ? 'font-semibold' : 'font-normal'}`}>
        {channel.type === 'dm' ? (channel.display_name || channel.name) : channel.name}
      </span>
      {isUnread && channel.unread_count > 0 && (
        <span className="min-w-[18px] h-4.5 flex items-center justify-center bg-pulse-500 text-white text-[10px] font-bold rounded-full px-1">
          {channel.unread_count > 99 ? '99+' : channel.unread_count}
        </span>
      )}
    </button>
  );
}

function UserItem({ member, onClick }: {
  member: { id: string; display_name: string; avatar_url?: string; presence: string; last_active_at?: string };
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-sm text-dark-500 hover:text-dark-200 hover:bg-dark-800/40 transition-all group"
    >
      <div className="relative flex-shrink-0">
        <div className="w-5 h-5 rounded-full bg-dark-700 flex items-center justify-center text-[10px] font-bold text-dark-400">
          {member.display_name[0]?.toUpperCase()}
        </div>
        <span className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-dark-900 ${PRESENCE_DOT[member.presence] || 'bg-dark-600'}`} />
      </div>
      <span className="truncate">{member.display_name}</span>
    </button>
  );
}

function SpaceBoardTree({ space, currentPath, onBoardClick }: {
  space: import('../../stores/projectStore').Space;
  currentPath: string;
  onBoardClick: (boardId: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const boards = space.boards || [];

  return (
    <div>
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-1.5 px-2 py-1 text-xs text-dark-600 hover:text-dark-400 transition-colors rounded-lg hover:bg-dark-800/30"
      >
        <span className="text-[9px]">{expanded ? '▾' : '▸'}</span>
        <span className="text-sm">{space.icon || '📁'}</span>
        <span className="flex-1 text-left font-medium text-dark-500 truncate">{space.name}</span>
      </button>
      {expanded && (
        <div className="ml-3 space-y-0.5">
          {boards.map(board => {
            const isActive = currentPath === `/app/projects/board/${board.id}`;
            return (
              <button
                key={board.id}
                onClick={() => onBoardClick(board.id)}
                className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-all ${
                  isActive
                    ? 'bg-dark-800 text-white'
                    : 'text-dark-500 hover:text-dark-200 hover:bg-dark-800/40'
                }`}
              >
                <span className="text-xs">{board.icon || '⬡'}</span>
                <span className="flex-1 text-left truncate">{board.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function getDmDisplayName(channel: Channel, members: { id: string; display_name: string }[], userId: string) {
  // Try to get the other person's name from metadata or members list
  if (channel.dm_user_id) {
    const m = members.find(m => m.id === channel.dm_user_id);
    if (m) return m.display_name;
  }
  return channel.name?.replace('dm-', '') || 'Direct Message';
}

export default function Sidebar({ onClose }: { onClose?: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { channels, activeChannelId, setActiveChannel, markRead, addChannel } = useChannelStore();
  const { workspace, members } = useWorkspaceStore();
  const { user } = useAuthStore();
  const { spaces, fetchSpaces } = useProjectStore();
  const [showProjects, setShowProjects] = useState(true);
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelType, setNewChannelType] = useState<'public' | 'private'>('public');
  const [creating, setCreating] = useState(false);
  const [showChannels, setShowChannels] = useState(true);
  const [showDMs, setShowDMs] = useState(true);
  const [showWorkspaceSettings, setShowWorkspaceSettings] = useState(false);
  const [showChannelBrowser, setShowChannelBrowser] = useState(false);
  const [sections, setSections] = useState<Section[]>([]);
  const [newSectionName, setNewSectionName] = useState('');
  const [showNewSection, setShowNewSection] = useState(false);
  const [sectionContextChannel, setSectionContextChannel] = useState<string | null>(null);

  useEffect(() => {
    if (!workspace?.id) return;
    api.get(`/workspaces/${workspace.id}/sections`)
      .then(r => setSections(r.data.data || []))
      .catch(() => {});
    fetchSpaces(workspace.id);
  }, [workspace?.id]);

  const createSection = async () => {
    if (!newSectionName.trim() || !workspace?.id) return;
    try {
      const r = await api.post(`/workspaces/${workspace.id}/sections`, { name: newSectionName.trim() });
      setSections(s => [...s, r.data.data]);
      setNewSectionName('');
      setShowNewSection(false);
    } catch { toast.error('Failed to create section'); }
  };

  const toggleSectionCollapse = async (section: Section) => {
    const updated = { ...section, is_collapsed: !section.is_collapsed };
    setSections(s => s.map(sec => sec.id === section.id ? updated : sec));
    api.patch(`/sections/${section.id}`, { is_collapsed: updated.is_collapsed }).catch(() => {});
  };

  const addChannelToSection = async (sectionId: string, channelId: string) => {
    const section = sections.find(s => s.id === sectionId);
    if (!section) return;
    const newIds = [...new Set([...section.channel_ids, channelId])];
    setSections(s => s.map(sec => sec.id === sectionId ? { ...sec, channel_ids: newIds } : sec));
    api.put(`/sections/${sectionId}/channels`, { channel_ids: newIds }).catch(() => {});
    setSectionContextChannel(null);
  };

  const deleteSection = async (sectionId: string) => {
    setSections(s => s.filter(sec => sec.id !== sectionId));
    api.delete(`/sections/${sectionId}`).catch(() => {});
  };

  const publicChannels = channels.filter(c => c.type === 'public' || c.type === 'private');
  const dmChannels = channels.filter(c => c.type === 'dm' || c.type === 'group_dm');

  // Channels in sections
  const sectionedChannelIds = new Set(sections.flatMap(s => s.channel_ids));
  const unsectionedPublicChannels = publicChannels.filter(c => !sectionedChannelIds.has(c.id));

  const handleSelectChannel = async (channelId: string) => {
    setActiveChannel(channelId);
    markRead(channelId);
    onClose?.(); // close sidebar on mobile
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim() || !workspace) return;
    setCreating(true);
    try {
      const res = await api.post('/channels', {
        name: newChannelName.trim(),
        type: newChannelType,
        workspace_id: workspace.id,
      });
      const channel = res.data.data;
      addChannel({ ...channel, unread_count: 0, member_count: 1 });
      setActiveChannel(channel.id);
      setNewChannelName('');
      setShowNewChannel(false);
      toast.success(`#${channel.name} created`);
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to create channel');
    } finally {
      setCreating(false);
    }
  };

  const handleStartDM = async (memberId: string) => {
    if (!workspace || memberId === user?.id) return;
    try {
      const res = await api.post('/channels/dm', {
        user_id: memberId,
        workspace_id: workspace.id,
      });
      const channel = res.data.data;
      if (!channels.find(c => c.id === channel.id)) {
        addChannel({ ...channel, unread_count: 0, member_count: 2 });
      }
      setActiveChannel(channel.id);
    } catch {
      toast.error('Could not open DM');
    }
  };

  return (
    <div className="flex flex-col bg-dark-900 border-r border-dark-800 overflow-hidden"
      style={{ width: '260px', minWidth: '260px' }}>

      {/* Workspace header */}
      <div className="px-4 py-3 border-b border-dark-800 flex items-center justify-between">
        <div>
          <h1 className="text-sm font-bold text-white truncate">{workspace?.name || 'Workspace'}</h1>
          <p className="text-[10px] text-dark-600 capitalize">{workspace?.plan} plan</p>
        </div>
        <button
          onClick={() => setShowWorkspaceSettings(true)}
          className="btn-ghost p-1.5 rounded-lg"
          title="Workspace settings"
        >
          <svg className="w-4 h-4 text-dark-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
          </svg>
        </button>
      </div>

      {/* Workspace settings modal */}
      <AnimatePresence>
        {showWorkspaceSettings && (
          <WorkspaceSettingsModal onClose={() => setShowWorkspaceSettings(false)} />
        )}
        {showChannelBrowser && (
          <ChannelBrowser onClose={() => setShowChannelBrowser(false)} />
        )}
      </AnimatePresence>

      {/* Search */}
      <div className="px-3 py-2.5">
        <button className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-dark-800 border border-dark-700
          text-dark-500 text-xs hover:border-dark-600 transition-all">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <span>Search</span>
          <span className="ml-auto text-dark-700 text-[10px]">⌘K</span>
        </button>
      </div>

      {/* Channel list */}
      <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-1">

        {/* Projects section */}
        <div className="mt-1">
          <div className="flex items-center justify-between">
            <button
              className="flex items-center gap-1 px-1 py-1 text-xs font-semibold text-dark-600 hover:text-dark-400 transition-colors uppercase tracking-wider"
              onClick={() => setShowProjects(!showProjects)}
            >
              <span className="text-[10px]">{showProjects ? '▾' : '▸'}</span>
              Projects
            </button>
            <button
              onClick={() => { navigate('/app/projects'); onClose?.(); }}
              className="px-1.5 py-0.5 text-[10px] text-dark-600 hover:text-dark-400 hover:bg-dark-800 rounded transition-all"
              title="All projects"
            >
              All
            </button>
          </div>

          <AnimatePresence>
            {showProjects && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-0.5 space-y-0.5"
              >
                {/* My Work shortcut */}
                <button
                  onClick={() => { navigate('/app/my-work'); onClose?.(); }}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-all ${
                    location.pathname === '/app/my-work'
                      ? 'bg-dark-800 text-white'
                      : 'text-dark-500 hover:text-dark-200 hover:bg-dark-800/40'
                  }`}
                >
                  <span className="text-xs">✓</span>
                  <span className="flex-1 text-left text-sm">My Work</span>
                </button>

                {/* Dashboards */}
                <button
                  onClick={() => { navigate('/app/dashboards'); onClose?.(); }}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-all ${
                    location.pathname.startsWith('/app/dashboards')
                      ? 'bg-dark-800 text-white'
                      : 'text-dark-500 hover:text-dark-200 hover:bg-dark-800/40'
                  }`}
                >
                  <span className="text-xs">📊</span>
                  <span className="flex-1 text-left text-sm">Dashboards</span>
                </button>

                {/* Goals */}
                <button
                  onClick={() => { navigate('/app/goals'); onClose?.(); }}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-all ${
                    location.pathname === '/app/goals'
                      ? 'bg-dark-800 text-white'
                      : 'text-dark-500 hover:text-dark-200 hover:bg-dark-800/40'
                  }`}
                >
                  <span className="text-xs">🎯</span>
                  <span className="flex-1 text-left text-sm">Goals</span>
                </button>

                {/* Spaces + boards tree */}
                {spaces.map(space => (
                  <SpaceBoardTree
                    key={space.id}
                    space={space}
                    currentPath={location.pathname}
                    onBoardClick={(boardId) => { navigate(`/app/projects/board/${boardId}`); onClose?.(); }}
                  />
                ))}

                {/* All projects link */}
                <button
                  onClick={() => { navigate('/app/projects'); onClose?.(); }}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all ${
                    location.pathname === '/app/projects'
                      ? 'bg-dark-800 text-white'
                      : 'text-dark-600 hover:text-dark-400 hover:bg-dark-800/40'
                  }`}
                >
                  <span>+</span>
                  <span>New space</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Channels section */}
        <div className="mt-1">
          <div className="flex items-center justify-between">
            <button
              className="flex items-center gap-1 px-1 py-1 text-xs font-semibold text-dark-600 hover:text-dark-400 transition-colors uppercase tracking-wider"
              onClick={() => setShowChannels(!showChannels)}
            >
              <span className="text-[10px]">{showChannels ? '▾' : '▸'}</span>
              Channels
            </button>
            <button
              onClick={() => setShowChannelBrowser(true)}
              title="Browse all channels"
              className="px-1.5 py-0.5 text-[10px] text-dark-600 hover:text-dark-400 hover:bg-dark-800 rounded transition-all"
            >
              Browse
            </button>
          </div>

          <AnimatePresence>
            {showChannels && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-0.5 space-y-0.5"
              >
                {/* Custom sections */}
                {sections.map(section => {
                  const sectionChannels = section.channel_ids
                    .map(id => publicChannels.find(c => c.id === id))
                    .filter(Boolean) as Channel[];
                  return (
                    <div key={section.id} className="mt-1">
                      <div className="flex items-center justify-between group/sec">
                        <button
                          onClick={() => toggleSectionCollapse(section)}
                          className="flex items-center gap-1 px-1 py-0.5 text-[10px] font-semibold text-dark-700 hover:text-dark-500 transition-colors uppercase tracking-wider"
                        >
                          <span className="text-[9px]">{section.is_collapsed ? '▸' : '▾'}</span>
                          {section.name}
                        </button>
                        <button
                          onClick={() => deleteSection(section.id)}
                          className="px-1 text-[10px] text-dark-700 hover:text-red-500 transition-colors opacity-0 group-hover/sec:opacity-100"
                          title="Remove section"
                        >
                          ×
                        </button>
                      </div>
                      {!section.is_collapsed && (
                        <div className="space-y-0.5 ml-1">
                          {sectionChannels.map(channel => (
                            <ChannelItem
                              key={channel.id}
                              channel={channel}
                              isActive={activeChannelId === channel.id}
                              onClick={() => handleSelectChannel(channel.id)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Loading skeleton */}
                {unsectionedPublicChannels.length === 0 && sections.length === 0 && (
                  <ChannelSkeletonGroup count={6} />
                )}

                {/* Unsectioned channels */}
                {unsectionedPublicChannels.map(channel => (
                  <div key={channel.id} className="relative group/chan">
                    <ChannelItem
                      channel={channel}
                      isActive={activeChannelId === channel.id}
                      onClick={() => handleSelectChannel(channel.id)}
                    />
                    {sections.length > 0 && (
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover/chan:opacity-100 transition-opacity">
                        <div className="relative">
                          <button
                            onClick={() => setSectionContextChannel(sectionContextChannel === channel.id ? null : channel.id)}
                            className="text-[10px] text-dark-700 hover:text-dark-400 px-1 rounded"
                            title="Move to section"
                          >
                            §
                          </button>
                          {sectionContextChannel === channel.id && (
                            <div className="absolute right-0 top-full mt-1 bg-dark-900 border border-dark-700 rounded-xl shadow-xl z-20 min-w-[140px] overflow-hidden">
                              <div className="px-3 py-1.5 border-b border-dark-800">
                                <p className="text-[10px] font-semibold text-dark-500 uppercase tracking-wider">Move to section</p>
                              </div>
                              {sections.map(s => (
                                <button
                                  key={s.id}
                                  onClick={() => addChannelToSection(s.id, channel.id)}
                                  className="w-full text-left px-3 py-2 text-xs text-dark-300 hover:bg-dark-800 transition-colors"
                                >
                                  {s.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Add channel button */}
                <button
                  onClick={() => setShowNewChannel(!showNewChannel)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-dark-600 hover:text-dark-400 hover:bg-dark-800/40 transition-all"
                >
                  <span className="text-base leading-none">+</span>
                  <span>Add channel</span>
                </button>

                {/* Add section button */}
                <button
                  onClick={() => setShowNewSection(!showNewSection)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-dark-600 hover:text-dark-400 hover:bg-dark-800/40 transition-all"
                >
                  <span className="text-base leading-none">§</span>
                  <span>Add section</span>
                </button>

                {/* Create section form */}
                <AnimatePresence>
                  {showNewSection && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="mx-1 mt-1 p-2 bg-dark-800 rounded-xl border border-dark-700 flex gap-1.5"
                    >
                      <input
                        autoFocus
                        value={newSectionName}
                        onChange={e => setNewSectionName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') createSection(); if (e.key === 'Escape') setShowNewSection(false); }}
                        placeholder="Section name"
                        className="flex-1 bg-dark-900 border border-dark-700 text-dark-100 placeholder-dark-600 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-pulse-500"
                      />
                      <button
                        onClick={createSection}
                        disabled={!newSectionName.trim()}
                        className="px-3 py-1.5 rounded-lg bg-pulse-500 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        Add
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Create channel form */}
                <AnimatePresence>
                  {showNewChannel && (
                    <motion.form
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      onSubmit={handleCreateChannel}
                      className="mx-1 mt-1 p-3 bg-dark-800 rounded-xl border border-dark-700 space-y-2"
                    >
                      <div className="flex gap-1.5">
                        <button type="button"
                          onClick={() => setNewChannelType('public')}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${newChannelType === 'public' ? 'bg-pulse-500/20 text-pulse-400 border border-pulse-500/30' : 'text-dark-500 hover:text-dark-300'}`}>
                          # Public
                        </button>
                        <button type="button"
                          onClick={() => setNewChannelType('private')}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${newChannelType === 'private' ? 'bg-pulse-500/20 text-pulse-400 border border-pulse-500/30' : 'text-dark-500 hover:text-dark-300'}`}>
                          🔒 Private
                        </button>
                      </div>
                      <input
                        autoFocus
                        value={newChannelName}
                        onChange={e => setNewChannelName(e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, '-'))}
                        placeholder="channel-name"
                        className="w-full bg-dark-900 border border-dark-700 text-dark-100 placeholder-dark-600
                          rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-pulse-500 font-mono"
                      />
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => setShowNewChannel(false)}
                          className="flex-1 py-1.5 text-xs text-dark-500 hover:text-dark-300 transition-colors">
                          Cancel
                        </button>
                        <button type="submit" disabled={creating || !newChannelName}
                          className="flex-1 py-1.5 rounded-lg bg-pulse-500 text-white text-xs font-semibold disabled:opacity-50">
                          {creating ? '...' : 'Create'}
                        </button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* DMs section */}
        <div className="mt-3">
          <button
            className="w-full flex items-center gap-1 px-1 py-1 text-xs font-semibold text-dark-600 hover:text-dark-400 transition-colors uppercase tracking-wider"
            onClick={() => setShowDMs(!showDMs)}
          >
            <span className="text-[10px]">{showDMs ? '▾' : '▸'}</span>
            Direct Messages
          </button>

          <AnimatePresence>
            {showDMs && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-0.5 space-y-0.5"
              >
                {dmChannels.map(channel => (
                  <ChannelItem
                    key={channel.id}
                    channel={channel}
                    isActive={activeChannelId === channel.id}
                    onClick={() => handleSelectChannel(channel.id)}
                  />
                ))}

                {/* Members list for new DM */}
                <div className="mt-2 border-t border-dark-800/50 pt-2">
                  <p className="px-3 text-[10px] font-semibold text-dark-700 uppercase tracking-wider mb-1">Team Members</p>
                  {members
                    .filter(m => m.id !== user?.id)
                    .slice(0, 15)
                    .map(member => (
                      <UserItem key={member.id} member={member} onClick={() => handleStartDM(member.id)} />
                    ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
