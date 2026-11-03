import { useEffect, useRef, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useChannelStore } from '../../stores/channelStore';
import { useMessageStore, Message } from '../../stores/messageStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import MessageItem from '../messaging/MessageItem';
import MessageInput from '../messaging/MessageInput';
import HuddlePanel from '../huddle/HuddlePanel';
import PinnedMessagesPanel from '../channel/PinnedMessagesPanel';
import BookmarksPanel from '../channel/BookmarksPanel';
import KeyboardShortcutsModal from '../messaging/KeyboardShortcutsModal';
import AISummaryPanel from '../channel/AISummaryPanel';
import ChannelAnalytics from '../channel/ChannelAnalytics';
import { MessageSkeletonGroup } from '../common/Skeleton';
import { format, isToday, isYesterday, isSameDay } from 'date-fns';
import toast from 'react-hot-toast';

function DateDivider({ date }: { date: string }) {
  const d = new Date(date);
  let label = format(d, 'EEEE, MMMM d');
  if (isToday(d)) label = 'Today';
  else if (isYesterday(d)) label = 'Yesterday';
  return (
    <div className="flex items-center gap-3 px-4 my-3">
      <div className="flex-1 h-px bg-dark-800" />
      <span className="text-xs font-semibold text-dark-600 bg-dark-950 px-2 select-none">{label}</span>
      <div className="flex-1 h-px bg-dark-800" />
    </div>
  );
}

type SidePanel = 'pins' | 'bookmarks' | null;

interface ReadReceiptData {
  lastReadMessageId: string;
  userDisplayName?: string;
  userAvatarUrl?: string;
}

const NOTIF_PREFS = [
  { value: 'all', label: 'All messages', desc: 'Get notified for every message' },
  { value: 'mentions', label: 'Mentions only', desc: 'Only when @mentioned' },
  { value: 'nothing', label: 'Nothing', desc: 'No notifications' },
];

export default function MainPanel({ onOpenSidebar }: { onOpenSidebar?: () => void }) {
  const { activeChannelId, channels, updateChannel } = useChannelStore();
  const { messagesByChannel, setMessages, prependMessages, typingUsers } = useMessageStore();
  const { workspace } = useWorkspaceStore();
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [showHuddle, setShowHuddle] = useState(false);
  const [huddleCount, setHuddleCount] = useState(0);
  const [sidePanel, setSidePanel] = useState<SidePanel>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showAISummary, setShowAISummary] = useState(false);
  const [showNotifPrefs, setShowNotifPrefs] = useState(false);
  const [notifPref, setNotifPref] = useState('all');
  const [isMuted, setIsMuted] = useState(false);
  const [readReceipt, setReadReceipt] = useState<ReadReceiptData | null>(null);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const loadingMoreRef = useRef(false);

  const activeChannel = channels.find(c => c.id === activeChannelId);
  const messages = activeChannelId ? (messagesByChannel[activeChannelId] || []) : [];
  const typing = activeChannelId ? (typingUsers[activeChannelId] || []) : [];

  useEffect(() => {
    if (!activeChannelId) return;
    setHasMore(true);
    setSidePanel(null);
    setShowNotifPrefs(false);
    setReadReceipt(null);
    loadMessages(activeChannelId);
    api.get(`/channels/${activeChannelId}/huddle`)
      .then(r => setHuddleCount(r.data.data?.length || 0))
      .catch(() => setHuddleCount(0));
    // Load channel notification prefs
    if (activeChannel) {
      setNotifPref((activeChannel as { notification_pref?: string }).notification_pref || 'all');
      setIsMuted(!!(activeChannel as { is_muted?: boolean }).is_muted);
    }
    // DM read receipts
    if (activeChannel?.type === 'dm') {
      api.get(`/messages/channels/${activeChannelId}/read-receipts`)
        .then(r => {
          const receipts = r.data.data || [];
          const otherReceipt = receipts.find((rec: { user_id: string }) => rec.user_id !== user?.id);
          if (otherReceipt) {
            setReadReceipt({
              lastReadMessageId: otherReceipt.last_read_message_id,
              userDisplayName: otherReceipt.display_name,
              userAvatarUrl: otherReceipt.avatar_url,
            });
          }
        })
        .catch(() => {});
    }
  }, [activeChannelId]);

  useEffect(() => {
    scrollToBottom();
    // Send read receipt for DM channels when new messages arrive
    if (activeChannel?.type === 'dm' && messages.length > 0) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg && lastMsg.user_id !== user?.id) {
        api.post(`/messages/channels/${activeChannelId}/read-receipt`, {
          message_id: lastMsg.id,
        }).catch(() => {});
      }
    }
  }, [messages.length, activeChannelId]);

  // Global ? key opens shortcuts modal
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
      if (e.key === '?' && !inInput && !e.ctrlKey && !e.metaKey) {
        setShowShortcuts(s => !s);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const loadMessages = async (channelId: string, before?: string) => {
    if (loading) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (before) params.set('before', before);
      const res = await api.get(`/channels/${channelId}/messages?${params}`);
      const newMessages: Message[] = res.data.data || [];
      if (before) {
        prependMessages(channelId, newMessages);
        setHasMore(newMessages.length === 50);
      } else {
        setMessages(channelId, newMessages);
        setHasMore(newMessages.length === 50);
      }
    } catch (err) {
      console.error('Failed to load messages:', err);
    } finally {
      setLoading(false);
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, 50);
  };

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el || loadingMoreRef.current || !hasMore || !activeChannelId) return;
    if (el.scrollTop < 200) {
      loadingMoreRef.current = true;
      const firstMsg = messages[0];
      if (firstMsg) {
        loadMessages(activeChannelId, firstMsg.id).finally(() => { loadingMoreRef.current = false; });
      }
    }
  }, [messages, hasMore, activeChannelId]);

  const toggleSidePanel = (panel: SidePanel) => {
    setSidePanel(p => p === panel ? null : panel);
  };

  const saveNotifPref = async (pref: string, muted: boolean) => {
    if (!activeChannelId) return;
    try {
      await api.patch(`/channels/${activeChannelId}/notifications`, {
        notification_pref: pref,
        is_muted: muted,
      });
      setNotifPref(pref);
      setIsMuted(muted);
    } catch {
      toast.error('Failed to update notification preferences');
    }
  };

  const handleMuteChannel = (muted: boolean) => {
    saveNotifPref(notifPref, muted);
  };

  const handleSetTopic = (topic: string) => {
    if (activeChannelId && activeChannel) {
      updateChannel?.(activeChannelId, { topic });
    }
  };

  if (!activeChannelId || !activeChannel) {
    return (
      <div className="flex-1 flex items-center justify-center bg-dark-950">
        <div className="text-center">
          <div className="text-5xl mb-4">💬</div>
          <h3 className="text-lg font-bold text-dark-400">Select a channel</h3>
          <p className="text-dark-600 text-sm mt-1">Choose a channel or start a direct message</p>
        </div>
      </div>
    );
  }

  const channelDisplayName = activeChannel.type === 'dm'
    ? (activeChannel.display_name || activeChannel.name?.replace('dm-', 'DM') || 'Direct Message')
    : activeChannel.name;

  return (
    <>
      <div className="flex-1 flex overflow-hidden">
        {/* Main column */}
        <div className="flex-1 flex flex-col overflow-hidden bg-dark-950">
          {/* Channel Header */}
          <div className="flex items-center justify-between px-3 md:px-5 border-b border-dark-800 bg-dark-950 flex-shrink-0" style={{ height: '48px' }}>
            <div className="flex items-center gap-2 md:gap-2.5 min-w-0">
              {/* Mobile hamburger */}
              <button
                onClick={onOpenSidebar}
                className="md:hidden p-1.5 -ml-1 text-dark-500 hover:text-dark-200 flex-shrink-0"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              {activeChannel.type === 'dm' ? (
                <span className="text-dark-400 font-medium text-sm flex-shrink-0">💬</span>
              ) : (
                <span className="text-dark-500 font-bold text-base flex-shrink-0">#</span>
              )}
              <h2 className="font-bold text-dark-100 text-sm truncate">{channelDisplayName}</h2>
              {activeChannel.topic && (
                <>
                  <div className="w-px h-4 bg-dark-800 flex-shrink-0" />
                  <p className="text-xs text-dark-600 truncate max-w-xs">{activeChannel.topic}</p>
                </>
              )}
            </div>

            <div className="flex items-center gap-0.5 flex-shrink-0">
              {/* Member count */}
              <button className="btn-ghost px-2 py-1.5 text-xs text-dark-500 gap-1.5 flex items-center">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                {activeChannel.member_count}
              </button>

              {/* Huddle */}
              <button
                onClick={() => setShowHuddle(true)}
                className={`btn-ghost px-2.5 py-1.5 text-xs gap-1.5 flex items-center font-medium transition-all ${
                  huddleCount > 0
                    ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg'
                    : 'text-dark-500 hover:text-emerald-400'
                }`}
                title="Start or join huddle"
              >
                <span>🎙</span>
                {huddleCount > 0 ? `${huddleCount} in huddle` : 'Huddle'}
              </button>

              {/* AI Summary */}
              {activeChannel.type !== 'dm' && (
                <button
                  onClick={() => setShowAISummary(true)}
                  title="AI Summary"
                  className="btn-ghost px-2.5 py-1.5 text-xs gap-1.5 flex items-center text-dark-500 hover:text-violet-400 transition-all font-medium"
                >
                  <span>✨</span>
                  <span>Summary</span>
                </button>
              )}

              {/* Channel Analytics */}
              {activeChannel.type !== 'dm' && (
                <button
                  onClick={() => setShowAnalytics(true)}
                  title="Channel Analytics"
                  className={`btn-ghost px-2 py-1.5 transition-all ${
                    showAnalytics ? 'text-pulse-400 bg-pulse-500/10' : 'text-dark-500 hover:text-dark-200'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </button>
              )}

              {/* Notification prefs */}
              <div className="relative">
                <button
                  onClick={() => setShowNotifPrefs(p => !p)}
                  title="Notification preferences"
                  className={`btn-ghost px-2 py-1.5 transition-all text-base ${
                    showNotifPrefs ? 'text-pulse-400 bg-pulse-500/10' :
                    isMuted ? 'text-dark-700 hover:text-dark-400' : 'text-dark-500 hover:text-dark-200'
                  }`}
                >
                  {isMuted ? '🔇' : '🔔'}
                </button>
                <AnimatePresence>
                  {showNotifPrefs && (
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      className="absolute top-full right-0 mt-1 bg-dark-900 border border-dark-700 rounded-xl shadow-2xl z-40 w-56 overflow-hidden"
                    >
                      <div className="px-3 py-2 border-b border-dark-800">
                        <p className="text-[10px] font-bold text-dark-500 uppercase tracking-wider">Notifications</p>
                      </div>
                      <div className="p-1">
                        {NOTIF_PREFS.map(p => (
                          <button
                            key={p.value}
                            onClick={() => { saveNotifPref(p.value, false); setShowNotifPrefs(false); }}
                            className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                              notifPref === p.value && !isMuted
                                ? 'bg-pulse-500/10 text-white'
                                : 'text-dark-300 hover:bg-dark-800'
                            }`}
                          >
                            <div className="text-sm font-medium">{p.label}</div>
                            <div className="text-[11px] text-dark-500">{p.desc}</div>
                          </button>
                        ))}
                        <div className="border-t border-dark-800 mt-1 pt-1">
                          <button
                            onClick={() => { saveNotifPref(notifPref, !isMuted); setShowNotifPrefs(false); }}
                            className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                              isMuted ? 'bg-amber-500/10 text-amber-400' : 'text-dark-300 hover:bg-dark-800'
                            }`}
                          >
                            <div className="text-sm font-medium">{isMuted ? '🔇 Muted' : '🔕 Mute channel'}</div>
                            <div className="text-[11px] text-dark-500">{isMuted ? 'Click to unmute' : 'Suppress all notifications'}</div>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Bookmarks */}
              <button
                onClick={() => toggleSidePanel('bookmarks')}
                className={`btn-ghost px-2 py-1.5 transition-all ${
                  sidePanel === 'bookmarks' ? 'text-amber-400 bg-amber-500/10' : 'text-dark-500 hover:text-dark-200'
                }`}
                title="Bookmarks"
              >
                🔖
              </button>

              {/* Pins */}
              <button
                onClick={() => toggleSidePanel('pins')}
                className={`btn-ghost px-2 py-1.5 transition-all ${
                  sidePanel === 'pins' ? 'text-pulse-400 bg-pulse-500/10' : 'text-dark-500 hover:text-dark-200'
                }`}
                title="Pinned messages"
              >
                📌
              </button>

              {/* Channel info / shortcuts */}
              <button
                onClick={() => setShowShortcuts(true)}
                className="btn-ghost px-2 py-1.5"
                title="Keyboard shortcuts (?)"
              >
                <svg className="w-4 h-4 text-dark-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={listRef} onScroll={handleScroll} className="flex-1 overflow-y-auto">
            {loading && messages.length > 0 && (
              <div className="flex justify-center py-3">
                <div className="flex items-center gap-2 text-xs text-dark-600">
                  <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Loading older messages...
                </div>
              </div>
            )}

            {!hasMore && (
              <div className="px-4 py-8 border-b border-dark-800/50 mb-2">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-pulse-500/20 to-violet-600/20 border border-pulse-500/20 flex items-center justify-center text-2xl mb-3">
                  {activeChannel.type === 'dm' ? '💬' : '#'}
                </div>
                <h3 className="text-xl font-black text-white mb-1">
                  {activeChannel.type === 'dm' ? channelDisplayName : `#${activeChannel.name}`}
                </h3>
                {activeChannel.description ? (
                  <p className="text-dark-400 text-sm">{activeChannel.description}</p>
                ) : activeChannel.type !== 'dm' ? (
                  <p className="text-dark-600 text-sm">This is the very beginning of the <strong className="text-dark-400">#{activeChannel.name}</strong> channel.</p>
                ) : null}
              </div>
            )}

            {loading && messages.length === 0 && (
              <MessageSkeletonGroup count={8} />
            )}

            {messages.reduce((acc: React.ReactNode[], msg, idx) => {
              const prev = messages[idx - 1];
              if (!prev || !isSameDay(new Date(msg.created_at), new Date(prev.created_at))) {
                acc.push(<DateDivider key={`date-${msg.id}`} date={msg.created_at} />);
              }
              acc.push(
                <MessageItem
                  key={msg.id}
                  message={msg}
                  prevMessage={prev}
                  readReceipt={activeChannel?.type === 'dm' && readReceipt ? readReceipt : undefined}
                />
              );
              return acc;
            }, [])}

            {typing.length > 0 && (
              <div className="px-4 py-2 flex items-center gap-2">
                <div className="flex gap-0.5">
                  {[0, 1, 2].map(i => (
                    <div key={i} className="w-1.5 h-1.5 rounded-full bg-dark-500 animate-bounce"
                      style={{ animationDelay: `${i * 0.15}s` }} />
                  ))}
                </div>
                <span className="text-xs text-dark-500">
                  {typing.map(t => t.displayName).join(', ')} {typing.length === 1 ? 'is' : 'are'} typing...
                </span>
              </div>
            )}

            <div ref={bottomRef} className="h-4" />
          </div>

          {/* Message Input */}
          <MessageInput
            channelId={activeChannelId}
            channelName={activeChannel.name || activeChannelId}
            onMessageSent={scrollToBottom}
            onShowShortcuts={() => setShowShortcuts(true)}
            onMuteChannel={handleMuteChannel}
            onSetTopic={handleSetTopic}
          />

          {/* Huddle panel */}
          <AnimatePresence>
            {showHuddle && (
              <HuddlePanel
                channelId={activeChannelId}
                channelName={activeChannel.name || 'channel'}
                onClose={() => setShowHuddle(false)}
              />
            )}
          </AnimatePresence>
        </div>

        {/* Side panels */}
        <AnimatePresence>
          {sidePanel === 'pins' && (
            <PinnedMessagesPanel
              key="pins"
              channelId={activeChannelId}
              channelName={activeChannel.name || activeChannelId}
              onClose={() => setSidePanel(null)}
            />
          )}
          {sidePanel === 'bookmarks' && (
            <BookmarksPanel
              key="bookmarks"
              channelId={activeChannelId}
              channelName={activeChannel.name || activeChannelId}
              onClose={() => setSidePanel(null)}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Global modals */}
      <AnimatePresence>
        {showShortcuts && (
          <KeyboardShortcutsModal key="shortcuts" onClose={() => setShowShortcuts(false)} />
        )}
        {showAISummary && activeChannel && (
          <AISummaryPanel
            key="ai-summary"
            channelId={activeChannelId!}
            channelName={activeChannel.name || activeChannelId!}
            onClose={() => setShowAISummary(false)}
          />
        )}
        {showAnalytics && activeChannel && (
          <ChannelAnalytics
            key="analytics"
            channelId={activeChannelId!}
            channelName={activeChannel.name || activeChannelId!}
            onClose={() => setShowAnalytics(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
