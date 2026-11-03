import { useState, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useAuthStore } from '../../stores/authStore';
import { useNavigate } from 'react-router-dom';
import wsClient from '../../services/websocket';
import SearchModal from '../search/SearchModal';
import NotificationsPanel from '../notifications/NotificationsPanel';
import FocusMode from '../focus/FocusMode';
import UserProfileModal from '../user/UserProfileModal';
import AnalyticsDashboard from '../analytics/AnalyticsDashboard';
import PeopleDirectory from '../workspace/PeopleDirectory';
import ThreadsPanel from '../channel/ThreadsPanel';
import ThemePicker from '../common/ThemePicker';
import SavedItemsPanel from '../saved/SavedItemsPanel';
import TasksPanel from '../tasks/TasksPanel';
import MorningDigest from '../digest/MorningDigest';
import api from '../../services/api';

const PRESENCE_COLORS: Record<string, string> = {
  online: 'bg-emerald-400',
  away: 'bg-amber-400',
  dnd: 'bg-red-500',
  offline: 'bg-dark-600',
};

export default function WorkspaceRail() {
  const { workspace } = useWorkspaceStore();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [activePanel, setActivePanel] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [urgentCount, setUrgentCount] = useState(0);
  const [focusActive, setFocusActive] = useState(false);

  useEffect(() => {
    // Load notification count
    api.get('/notifications?limit=1&unread=true').then(res => {
      const items = res.data.data || [];
      setUnreadCount(items.filter((n: { is_read: boolean }) => !n.is_read).length);
    }).catch(() => {});

    // Load urgent notification count
    api.get('/notifications/urgent-count').then(res => {
      setUrgentCount(res.data.data?.count || 0);
    }).catch(() => {});

    // Check focus status
    api.get('/focus/current').then(res => {
      setFocusActive(!!res.data.data);
    }).catch(() => {});

    // Keyboard shortcut
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setActivePanel(p => p === 'search' ? null : 'search');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleLogout = () => {
    wsClient.disconnect();
    logout();
    navigate('/');
  };

  const toggle = (panel: string) => setActivePanel(p => p === panel ? null : panel);

  const initials = workspace?.name
    ? workspace.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
    : 'P';

  const notifBadge = urgentCount > 0 ? urgentCount : (unreadCount > 0 ? unreadCount : undefined);

  const navItems = [
    { key: 'messages', icon: '💬', label: 'Messages', active: true },
    {
      key: 'notifications', icon: '🔔', label: 'Notifications',
      badge: notifBadge,
      urgent: urgentCount > 0,
    },
    { key: 'search', icon: '🔍', label: 'Search (⌘K)' },
    { key: 'threads', icon: '🧵', label: 'Threads' },
    { key: 'projects', icon: '📋', label: 'Projects', navigate: '/app/projects' },
    { key: 'tasks', icon: '✅', label: 'Tasks' },
    { key: 'people', icon: '👥', label: 'People' },
    { key: 'focus', icon: '🎯', label: 'Focus Mode', active: focusActive },
    { key: 'analytics', icon: '📊', label: 'Analytics' },
    { key: 'saved', icon: '🔖', label: 'Saved Items' },
    { key: 'digest', icon: '📋', label: 'Morning Digest' },
  ];

  return (
    <>
      <div className="flex flex-col items-center py-3 gap-2 border-r border-dark-800 bg-dark-950"
        style={{ width: '68px', minWidth: '68px' }}>

        {/* Workspace icon */}
        <button className="w-10 h-10 rounded-xl bg-gradient-to-br from-pulse-500 to-violet-600
          flex items-center justify-center text-white font-black text-sm
          hover:rounded-2xl transition-all duration-200 shadow-lg shadow-pulse-500/20 mb-1"
          title={workspace?.name || 'Workspace'}
        >
          {initials}
        </button>

        <div className="w-5 h-px bg-dark-800 my-1" />

        {/* Nav icons */}
        {navItems.map(item => (
          <button
            key={item.key}
            title={item.label}
            onClick={() => {
              if ((item as { navigate?: string }).navigate) { navigate((item as { navigate: string }).navigate); }
              else if (item.key !== 'messages') toggle(item.key);
            }}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center text-lg transition-all duration-150
              ${item.active || activePanel === item.key
                ? 'bg-pulse-500/15 text-pulse-400 border border-pulse-500/20'
                : 'text-dark-500 hover:text-dark-200 hover:bg-dark-800'
              }`}
          >
            {item.icon}
            {item.badge && (
              <span className={`absolute -top-1 -right-1 w-4 h-4 rounded-full text-white text-[9px] font-bold flex items-center justify-center ${
                (item as { urgent?: boolean }).urgent ? 'bg-red-500' : 'bg-dark-600'
              }`}>
                {item.badge > 9 ? '9+' : item.badge}
              </span>
            )}
            {item.key === 'focus' && focusActive && (
              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-400 border border-dark-950 animate-pulse" />
            )}
          </button>
        ))}

        <div className="flex-1" />

        {/* Theme button */}
        <div className="relative">
          <button
            title="Accent color"
            onClick={() => toggle('theme')}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
              activePanel === 'theme'
                ? 'bg-pulse-500/15 text-pulse-400 border border-pulse-500/20'
                : 'text-dark-600 hover:text-dark-300 hover:bg-dark-800'
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
            </svg>
          </button>
          <AnimatePresence>
            {activePanel === 'theme' && (
              <div className="absolute bottom-0 left-full ml-2 z-50">
                <ThemePicker onClose={() => setActivePanel(null)} />
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* User avatar */}
        <div className="relative">
          <button
            title={user?.display_name}
            onClick={() => toggle('profile')}
            className={`w-9 h-9 rounded-full bg-gradient-to-br from-dark-700 to-dark-600 border
              flex items-center justify-center text-xs font-bold text-dark-300
              hover:border-dark-500 transition-all ${activePanel === 'profile' ? 'border-pulse-500/50' : 'border-dark-700'}`}
          >
            {user?.display_name?.[0]?.toUpperCase() || 'U'}
          </button>
          <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-dark-950
            ${PRESENCE_COLORS[user?.presence || 'online']}`} />
        </div>
      </div>

      {/* Overlays */}
      <AnimatePresence>
        {activePanel === 'search' && (
          <SearchModal key="search" onClose={() => setActivePanel(null)} />
        )}
        {activePanel === 'notifications' && (
          <NotificationsPanel key="notifications" onClose={() => setActivePanel(null)} />
        )}
        {activePanel === 'focus' && (
          <FocusMode key="focus" onClose={() => setActivePanel(null)} />
        )}
        {activePanel === 'profile' && (
          <UserProfileModal key="profile" onClose={() => setActivePanel(null)} onLogout={handleLogout} />
        )}
        {activePanel === 'analytics' && (
          <AnalyticsDashboard key="analytics" onClose={() => setActivePanel(null)} />
        )}
        {activePanel === 'people' && (
          <PeopleDirectory key="people" onClose={() => setActivePanel(null)} />
        )}
        {activePanel === 'threads' && (
          <ThreadsPanel key="threads" onClose={() => setActivePanel(null)} />
        )}
        {activePanel === 'saved' && (
          <SavedItemsPanel key="saved" onClose={() => setActivePanel(null)} />
        )}
        {activePanel === 'tasks' && (
          <TasksPanel key="tasks" onClose={() => setActivePanel(null)} />
        )}
        {activePanel === 'digest' && (
          <MorningDigest key="digest" onClose={() => setActivePanel(null)} />
        )}
      </AnimatePresence>
    </>
  );
}
