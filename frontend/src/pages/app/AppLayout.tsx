import { useEffect, useState } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useChannelStore, Channel } from '../../stores/channelStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useMessageStore, Message } from '../../stores/messageStore';
import api from '../../services/api';
import wsClient from '../../services/websocket';
import WorkspaceRail from '../../components/layout/WorkspaceRail';
import Sidebar from '../../components/layout/Sidebar';
import MainPanel from '../../components/layout/MainPanel';
import ThreadPanel from '../../components/layout/ThreadPanel';
import WebhooksPage from './WebhooksPage';
import TasksPage from './TasksPage';
import ProjectsPage from './ProjectsPage';
import BoardPage from './BoardPage';
import MyWorkPage from './MyWorkPage';
import DashboardsPage from './DashboardsPage';
import DashboardDetailPage from './DashboardDetailPage';
import GoalsPage from './GoalsPage';
import { Navigate } from 'react-router-dom';
import OnboardingWizard from '../../components/onboarding/OnboardingWizard';
import ErrorBoundary from '../../components/common/ErrorBoundary';
import { playNotificationSound } from '../../utils/sounds';
import { format } from 'date-fns';
import MorningDigest from '../../components/digest/MorningDigest';
import TimerWidget from '../../components/projects/TimerWidget';
import QuickAddTaskModal from '../../components/projects/QuickAddTaskModal';

export default function AppLayout() {
  const { token, user, logout } = useAuthStore();
  const { setChannels, setActiveChannel, activeChannelId, incrementUnread, updateChannel } = useChannelStore();
  const { setWorkspace, setMembers, updatePresence } = useWorkspaceStore();
  const { addMessage, updateMessage, deleteMessage, addReaction, removeReaction, setTyping } = useMessageStore();
  const { activeThread } = useMessageStore();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showDigest, setShowDigest] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  useEffect(() => {
    if (!token) { navigate('/'); return; }
    initWorkspace();
    return () => wsClient.disconnect();
  }, [token]);

  // Cmd+Shift+T — global quick-add task
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'T') {
        e.preventDefault();
        setShowQuickAdd(true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  const initWorkspace = async () => {
    try {
      const [wsRes, channelsRes, membersRes] = await Promise.all([
        api.get('/workspaces/me'),
        api.get('/channels'),
        api.get('/users'),
      ]);

      const workspace = wsRes.data.data;
      setWorkspace(workspace);
      setChannels(channelsRes.data.data || []);
      setMembers(membersRes.data.data || []);

      // Auto-select #general or first channel
      const channels = channelsRes.data.data || [];
      const general = channels.find((c: { name: string }) => c.name === 'general') || channels[0];
      if (general) setActiveChannel(general.id);

      // Show onboarding for new users
      if (workspace && !(workspace as { onboarding_completed?: boolean }).onboarding_completed) {
        const userRes = await api.get('/users/me').catch(() => null);
        if (userRes && !userRes.data.data?.onboarding_completed) {
          setShowOnboarding(true);
        }
      }

      // Check if morning digest should auto-show
      const today = format(new Date(), 'yyyy-MM-dd');
      const digestKey = `pulse_digest_${today}`;
      if (!localStorage.getItem(digestKey)) {
        // Check if user has been away for 4+ hours
        const userRes2 = await api.get('/users/me').catch(() => null);
        const lastActive = userRes2?.data?.data?.last_active_at;
        if (lastActive) {
          const hoursSince = (Date.now() - new Date(lastActive).getTime()) / (1000 * 60 * 60);
          if (hoursSince >= 4) {
            setShowDigest(true);
          }
        }
      }

      // Connect WebSocket
      wsClient.connect(token!);
      setupWsHandlers();
    } catch (err) {
      console.error('Failed to init workspace:', err);
    } finally {
      setLoading(false);
    }
  };

  const setupWsHandlers = () => {
    wsClient.on('message.new', (payload) => {
      const msg = payload.message as Parameters<typeof addMessage>[0];
      addMessage(msg);
      // Increment unread if not the active channel
      const currentActiveId = useChannelStore.getState().activeChannelId;
      if (msg.channel_id !== currentActiveId) {
        incrementUnread(msg.channel_id);
        // Play notification sound if user is not in DND mode
        const currentUser = useAuthStore.getState().user;
        if (currentUser?.presence !== 'dnd') {
          playNotificationSound();
        }
      }
      updateChannel(msg.channel_id, {
        last_message_preview: msg.content.substring(0, 60),
        last_message_at: msg.created_at,
      });
    });

    wsClient.on('message.updated', (p) => {
      updateMessage(p.message_id as string, { content: p.content as string, is_edited: true });
    });

    wsClient.on('message.link_previews', (p) => {
      updateMessage(p.message_id as string, { link_previews: p.link_previews as Message['link_previews'] });
    });

    wsClient.on('message.deleted', (p) => {
      deleteMessage(p.message_id as string, p.channel_id as string);
    });

    wsClient.on('reaction.added', (p) => {
      addReaction(p.message_id as string, p.emoji as string, p.user_id as string);
    });

    wsClient.on('reaction.removed', (p) => {
      removeReaction(p.message_id as string, p.emoji as string, p.user_id as string);
    });

    wsClient.on('presence.update', (p) => {
      updatePresence(p.user_id as string, p.status as string);
    });

    wsClient.on('typing.start', (p) => {
      const { user_id, channel_id } = p as { user_id: string; channel_id: string };
      if (user_id === user?.id) return;
      const member = useWorkspaceStore.getState().members.find(m => m.id === user_id);
      setTyping(channel_id, user_id, member?.display_name || 'Someone', true);
      setTimeout(() => setTyping(channel_id, user_id, '', false), 4000);
    });

    wsClient.on('channel.created', (p) => {
      const ch = p.channel as Channel;
      if (ch) useChannelStore.getState().addChannel(ch);
    });
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-dark-950">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pulse-500 to-violet-600 flex items-center justify-center text-white font-black animate-pulse-glow">P</div>
          <p className="text-dark-500 text-sm">Loading workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="h-screen flex overflow-hidden bg-dark-950">
        {/* Mobile sidebar overlay backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/60 z-30 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Workspace Rail — hidden on mobile (bottom nav instead) */}
        <div className="hidden md:flex flex-shrink-0">
          <WorkspaceRail />
        </div>

        {/* Sidebar — slide-in on mobile */}
        <div className={`
          fixed inset-y-0 left-0 z-40 flex md:relative md:flex md:translate-x-0 transition-transform duration-200
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          md:flex-shrink-0
        `}>
          <Sidebar onClose={() => setSidebarOpen(false)} />
        </div>

        {/* Main Panel */}
        <div className="flex-1 flex overflow-hidden min-w-0">
          <ErrorBoundary>
            <Routes>
              <Route path="integrations" element={<WebhooksPage />} />
              <Route path="tasks" element={<Navigate to="/app/projects" replace />} />
              <Route path="projects" element={<ProjectsPage />} />
              <Route path="projects/board/:boardId" element={<BoardPage />} />
              <Route path="my-work" element={<MyWorkPage />} />
              <Route path="dashboards" element={<DashboardsPage />} />
              <Route path="dashboards/:id" element={<DashboardDetailPage />} />
              <Route path="goals" element={<GoalsPage />} />
              <Route path="*" element={
                <>
                  <MainPanel onOpenSidebar={() => setSidebarOpen(true)} />
                  {activeThread && <ThreadPanel />}
                </>
              } />
            </Routes>
          </ErrorBoundary>
        </div>

        {/* Mobile bottom navigation */}
        <div className="fixed bottom-0 left-0 right-0 z-20 md:hidden bg-dark-950 border-t border-dark-800 flex items-center justify-around px-2 py-1 safe-area-pb">
          <button
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center gap-0.5 px-4 py-2 text-dark-500 hover:text-dark-200 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            <span className="text-[10px]">Channels</span>
          </button>
          <button className="flex flex-col items-center gap-0.5 px-4 py-2 text-pulse-400">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            <span className="text-[10px]">Messages</span>
          </button>
          <button className="flex flex-col items-center gap-0.5 px-4 py-2 text-dark-500 hover:text-dark-200 transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <span className="text-[10px]">Search</span>
          </button>
          <button className="flex flex-col items-center gap-0.5 px-4 py-2 text-dark-500 hover:text-dark-200 transition-colors">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-dark-700 to-dark-600 flex items-center justify-center text-[10px] font-bold text-dark-300">
              {user?.display_name?.[0]?.toUpperCase()}
            </div>
            <span className="text-[10px]">Me</span>
          </button>
        </div>

        {/* Onboarding wizard overlay */}
        {showOnboarding && (
          <OnboardingWizard onComplete={() => setShowOnboarding(false)} />
        )}

        {/* Morning digest auto-show */}
        {showDigest && (
          <MorningDigest onClose={() => setShowDigest(false)} />
        )}

        {/* Global timer chip */}
        <TimerWidget />

        {/* Cmd+Shift+T quick-add task */}
        {showQuickAdd && (
          <QuickAddTaskModal onClose={() => setShowQuickAdd(false)} />
        )}
      </div>
    </ErrorBoundary>
  );
}
