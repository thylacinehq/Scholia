import { useState, useRef, useEffect } from 'react';
import { format, isToday, isYesterday, formatDistanceToNow } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import { Message, Reaction } from '../../stores/messageStore';
import { useAuthStore } from '../../stores/authStore';
import { useMessageStore } from '../../stores/messageStore';
import api from '../../services/api';
import toast from 'react-hot-toast';
import ThreadInline from './ThreadInline';
import MessageRenderer from './MessageRenderer';
import PollMessage from './PollMessage';
import EmojiPicker from '../common/EmojiPicker';
import ForwardMessageModal from './ForwardMessageModal';

function AudioPlayer({ src, filename }: { src: string; filename: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => { setPlaying(false); setProgress(0); };
    const onTimeUpdate = () => setProgress(audio.currentTime);
    const onLoaded = () => setDuration(audio.duration);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoaded);
    return () => {
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoaded);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) { audio.pause(); setPlaying(false); }
    else { audio.play(); setPlaying(true); }
  };

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  return (
    <div className="flex items-center gap-2.5 bg-dark-800 border border-dark-700 rounded-xl px-3 py-2.5 max-w-xs">
      <audio ref={audioRef} src={src} preload="metadata" />
      <button
        onClick={togglePlay}
        className="w-8 h-8 rounded-full bg-pulse-500/20 hover:bg-pulse-500/30 flex items-center justify-center text-pulse-300 flex-shrink-0 transition-colors"
      >
        {playing ? (
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M6 4h4v16H6zm8 0h4v16h-4z"/>
          </svg>
        ) : (
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z"/>
          </svg>
        )}
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-dark-400 font-medium truncate">🎙 Voice message</span>
          <span className="text-[10px] text-dark-600 ml-2 flex-shrink-0">
            {duration > 0 ? fmt(playing ? progress : duration) : ''}
          </span>
        </div>
        <div
          className="h-1 bg-dark-700 rounded-full overflow-hidden cursor-pointer"
          onClick={e => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            if (audioRef.current) audioRef.current.currentTime = ratio * duration;
          }}
        >
          <div
            className="h-full bg-pulse-400 rounded-full transition-all"
            style={{ width: duration > 0 ? `${(progress / duration) * 100}%` : '0%' }}
          />
        </div>
      </div>
    </div>
  );
}

function FileAttachmentView({ file }: { file: { id: string; filename: string; mime_type: string; size_bytes: number; storage_url: string } }) {
  const isImage = file.mime_type?.startsWith('image/');
  const isPdf = file.mime_type === 'application/pdf';
  const isVideo = file.mime_type?.startsWith('video/');
  const isAudio = file.mime_type?.startsWith('audio/');

  if (isImage) {
    return (
      <a href={file.storage_url} target="_blank" rel="noopener noreferrer" className="group block max-w-sm">
        <div className="rounded-xl overflow-hidden border border-dark-700 max-w-xs">
          <img src={file.storage_url} alt={file.filename} className="max-h-64 w-auto object-contain bg-dark-800" loading="lazy" />
        </div>
      </a>
    );
  }

  if (isAudio) {
    return <AudioPlayer src={file.storage_url} filename={file.filename} />;
  }

  return (
    <a href={file.storage_url} target="_blank" rel="noopener noreferrer" className="group block max-w-sm">
      <div className="flex items-center gap-2.5 bg-dark-800 border border-dark-700 rounded-xl px-3 py-2.5 hover:border-dark-600 transition-colors">
        <div className="w-9 h-9 rounded-lg bg-dark-700 flex items-center justify-center text-lg flex-shrink-0">
          {isPdf ? '📄' : isVideo ? '🎥' : '📎'}
        </div>
        <div className="min-w-0">
          <p className="text-sm text-dark-200 font-medium truncate max-w-[180px] group-hover:text-white transition-colors">{file.filename}</p>
          <p className="text-xs text-dark-600">{(file.size_bytes / 1024).toFixed(0)} KB</p>
        </div>
        <svg className="w-4 h-4 text-dark-600 group-hover:text-dark-400 flex-shrink-0 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
      </div>
    </a>
  );
}

function formatTime(dateStr: string) {
  const d = new Date(dateStr);
  if (isToday(d)) return format(d, 'h:mm a');
  if (isYesterday(d)) return `Yesterday ${format(d, 'h:mm a')}`;
  return format(d, 'MMM d, h:mm a');
}

function Avatar({ name, avatarUrl, size = 'md' }: { name: string; avatarUrl?: string; size?: 'sm' | 'md' }) {
  const sz = size === 'sm' ? 'w-6 h-6 text-[9px]' : 'w-8 h-8 text-xs';
  if (avatarUrl) {
    return <img src={avatarUrl} alt={name} className={`${sz} rounded-full object-cover flex-shrink-0`} />;
  }
  return (
    <div className={`${sz} rounded-full bg-gradient-to-br from-pulse-500/60 to-violet-600/60 flex items-center justify-center font-bold text-white flex-shrink-0`}>
      {name[0]?.toUpperCase()}
    </div>
  );
}

interface ThreadPreview {
  reply_count: number;
  last_reply_at: string;
  participants: { user_id: string; display_name: string }[];
}

interface MessageMeta {
  type?: string;
  poll_id?: string;
  original_id?: string;
  original_author?: string;
}

interface ReadReceipt {
  lastReadMessageId: string;
  userDisplayName?: string;
  userAvatarUrl?: string;
}

interface Props {
  message: Message;
  prevMessage?: Message;
  isFirst?: boolean;
  readReceipt?: ReadReceipt;
}

interface ReactionUser {
  user_id: string;
  display_name: string;
}

function ReactionTooltip({ messageId, emoji, visible }: { messageId: string; emoji: string; visible: boolean }) {
  const [users, setUsers] = useState<ReactionUser[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!visible || loaded) return;
    let cancelled = false;
    api.get(`/messages/${messageId}/reactions`)
      .then(r => {
        if (cancelled) return;
        const allReactions: { emoji: string; users: ReactionUser[] }[] = r.data.data || [];
        const match = allReactions.find((rx: { emoji: string }) => rx.emoji === emoji);
        setUsers(match?.users || []);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => { cancelled = true; };
  }, [visible, loaded, messageId, emoji]);

  if (!visible) return null;

  const displayNames = users.map(u => u.display_name);
  let text: string;
  if (!loaded) {
    text = 'Loading...';
  } else if (displayNames.length === 0) {
    text = emoji;
  } else if (displayNames.length <= 3) {
    text = displayNames.join(', ');
  } else {
    text = `${displayNames.slice(0, 3).join(', ')}, +${displayNames.length - 3} others`;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 4 }}
      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1.5 bg-dark-900 border border-dark-700 rounded-lg shadow-xl text-xs text-dark-200 whitespace-nowrap z-40 pointer-events-none"
    >
      {text}
      <div className="absolute top-full left-1/2 -translate-x-1/2 w-2 h-2 bg-dark-900 border-r border-b border-dark-700 rotate-45 -mt-1" />
    </motion.div>
  );
}

export default function MessageItem({ message, prevMessage, isFirst, readReceipt }: Props) {
  const { user } = useAuthStore();
  const { updateMessage, setActiveThread } = useMessageStore();
  const [showActions, setShowActions] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showForward, setShowForward] = useState(false);
  const [threadExpanded, setThreadExpanded] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [hoveredReaction, setHoveredReaction] = useState<string | null>(null);
  const [aiTaskDraft, setAiTaskDraft] = useState<Record<string, unknown> | null>(null);
  const [aiTaskLoading, setAiTaskLoading] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);

  const isOwn = message.user_id === user?.id;
  const isDeleted = message.is_deleted;
  const meta = (message.metadata || {}) as MessageMeta;

  const isContinuation = prevMessage &&
    prevMessage.user_id === message.user_id &&
    !prevMessage.thread_id &&
    (new Date(message.created_at).getTime() - new Date(prevMessage.created_at).getTime()) < 5 * 60 * 1000;

  const handleReaction = async (emoji: string) => {
    try {
      await api.post(`/messages/${message.id}/reactions`, { emoji });
    } catch {
      toast.error('Failed to add reaction');
    }
    setShowEmojiPicker(false);
  };

  const handleRemoveReaction = async (emoji: string) => {
    try {
      await api.delete(`/messages/${message.id}/reactions/${emoji}`);
    } catch {
      toast.error('Failed to remove reaction');
    }
  };

  const handleEdit = async () => {
    if (editContent.trim() === message.content) { setEditing(false); return; }
    try {
      await api.patch(`/messages/${message.id}`, { content: editContent.trim() });
      setEditing(false);
    } catch {
      toast.error('Failed to edit message');
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this message?')) return;
    try {
      await api.delete(`/messages/${message.id}`);
    } catch {
      toast.error('Failed to delete message');
    }
  };

  const handlePin = async () => {
    try {
      await api.post(`/messages/${message.id}/pin`);
      updateMessage(message.id, { is_pinned: !message.is_pinned });
      toast.success(message.is_pinned ? 'Unpinned' : 'Pinned');
    } catch {
      toast.error('Failed to pin message');
    }
  };

  if (isDeleted) {
    return (
      <div className={`px-4 py-0.5 ${isContinuation ? '' : 'pt-3'}`}>
        <p className="text-dark-700 text-sm italic">[Message deleted]</p>
      </div>
    );
  }

  const isPollMessage = meta.type === 'poll' && meta.poll_id;
  const isForwardedMessage = meta.type === 'forward';

  return (
    <>
      <div
        className={`message-hover relative px-4 group ${isContinuation ? 'py-0.5' : 'pt-3 pb-0.5'}`}
        onMouseEnter={() => setShowActions(true)}
        onMouseLeave={() => { setShowActions(false); setShowEmojiPicker(false); }}
      >
        <div className="flex gap-3">
          {/* Avatar / grouped timestamp */}
          <div className="flex-shrink-0 w-8">
            {!isContinuation ? (
              <Avatar name={message.display_name} avatarUrl={message.avatar_url} />
            ) : (
              <span className="text-[10px] text-dark-700 leading-6 select-none opacity-0 group-hover:opacity-100 transition-opacity">
                {format(new Date(message.created_at), 'h:mm')}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            {/* Header */}
            {!isContinuation && (
              <div className="flex items-baseline gap-2 mb-0.5">
                <span className="font-semibold text-dark-100 text-sm hover:underline cursor-pointer">
                  {message.display_name}
                </span>
                {message.status_emoji && <span className="text-sm">{message.status_emoji}</span>}
                <span className="text-xs text-dark-600">{formatTime(message.created_at)}</span>
                {message.is_edited && <span className="text-[10px] text-dark-700">(edited)</span>}
                {message.is_pinned && <span className="text-[10px] text-amber-600">📌 pinned</span>}
                {message.priority === 'urgent' && (
                  <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded-full font-medium">🚨 urgent</span>
                )}
                {isForwardedMessage && (
                  <span className="text-[10px] text-dark-600">↗ forwarded</span>
                )}
              </div>
            )}

            {/* Content */}
            {editing ? (
              <div className="mt-1">
                <textarea
                  value={editContent}
                  onChange={e => setEditContent(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleEdit(); }
                    if (e.key === 'Escape') setEditing(false);
                  }}
                  className="w-full bg-dark-800 border border-pulse-500/30 rounded-xl px-3 py-2 text-sm text-dark-100 focus:outline-none focus:ring-1 focus:ring-pulse-500 resize-none"
                  rows={3}
                  autoFocus
                />
                <div className="flex items-center gap-2 mt-1.5 text-xs text-dark-600">
                  <span>Press <kbd className="px-1 bg-dark-700 rounded">Enter</kbd> to save, <kbd className="px-1 bg-dark-700 rounded">Esc</kbd> to cancel</span>
                  <button onClick={handleEdit} className="text-emerald-400 hover:text-emerald-300 font-semibold">Save</button>
                  <button onClick={() => setEditing(false)} className="text-dark-500 hover:text-dark-300">Cancel</button>
                </div>
              </div>
            ) : isPollMessage ? (
              <PollMessage pollId={meta.poll_id!} />
            ) : (
              <MessageRenderer
                content={message.content}
                linkPreviews={(message as Message & { link_previews?: unknown[] }).link_previews as Parameters<typeof MessageRenderer>[0]['linkPreviews']}
              />
            )}

            {/* File attachments */}
            {message.files && message.files.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {message.files.map(file => {
                  const isImage = file.mime_type?.startsWith('image/');
                  const isPdf = file.mime_type === 'application/pdf';
                  const isVideo = file.mime_type?.startsWith('video/');
                  return (
                    <FileAttachmentView key={file.id} file={file} />
                  );
                })}
              </div>
            )}

            {/* Reactions */}
            {message.reactions && message.reactions.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {message.reactions.map((r: Reaction) => {
                  const myReaction = r.user_ids.includes(user?.id || '');
                  return (
                    <div
                      key={r.emoji}
                      className="relative"
                      onMouseEnter={() => setHoveredReaction(r.emoji)}
                      onMouseLeave={() => setHoveredReaction(null)}
                    >
                      <button
                        onClick={() => myReaction ? handleRemoveReaction(r.emoji) : handleReaction(r.emoji)}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-all ${
                          myReaction
                            ? 'bg-pulse-500/15 border-pulse-500/30 text-pulse-300'
                            : 'bg-dark-800 border-dark-700 text-dark-400 hover:border-dark-600'
                        }`}
                        title={`${r.count} ${r.count === 1 ? 'reaction' : 'reactions'}`}
                      >
                        <span>{r.emoji}</span>
                        <span className="font-semibold">{r.count}</span>
                      </button>
                      <AnimatePresence>
                        <ReactionTooltip
                          messageId={message.id}
                          emoji={r.emoji}
                          visible={hoveredReaction === r.emoji}
                        />
                      </AnimatePresence>
                    </div>
                  );
                })}
                <div className="relative">
                  <button
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    className="flex items-center px-2 py-0.5 rounded-full text-xs border border-dark-700 text-dark-600 hover:text-dark-400 hover:border-dark-600 transition-all"
                  >
                    +
                  </button>
                  <AnimatePresence>
                    {showEmojiPicker && (
                      <motion.div
                        initial={{ opacity: 0, y: 4, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        className="absolute bottom-full left-0 mb-1 z-30"
                      >
                        <EmojiPicker onSelect={handleReaction} onClose={() => setShowEmojiPicker(false)} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}

            {/* Thread indicator with inline preview */}
            {!message.thread_id && (message.thread_count > 0 || (message as Message & { thread_preview?: ThreadPreview }).thread_preview) && (() => {
              const threadPreview = (message as Message & { thread_preview?: ThreadPreview }).thread_preview;
              const replyCount = threadPreview?.reply_count || message.thread_count;
              const participants = threadPreview?.participants || [];
              const lastReplyAt = threadPreview?.last_reply_at || message.last_reply_at;

              return (
                <div className="mt-1.5">
                  {/* Thread preview bar */}
                  <button
                    onClick={() => setActiveThread(message.id)}
                    className="flex items-center gap-2 bg-dark-800/50 hover:bg-dark-800 rounded-lg px-3 py-1.5 transition-colors group/thread w-full text-left"
                  >
                    {/* Participant avatars (overlapping, max 3) */}
                    <div className="flex -space-x-1.5 flex-shrink-0">
                      {(participants.length > 0 ? participants.slice(0, 3) : [{ user_id: '', display_name: '?' }]).map((p, i) => (
                        <div
                          key={p.user_id || i}
                          className="w-5 h-5 rounded-full bg-gradient-to-br from-pulse-500/50 to-violet-600/50 border-2 border-dark-900 flex items-center justify-center text-[8px] font-bold text-white"
                        >
                          {p.display_name[0]?.toUpperCase()}
                        </div>
                      ))}
                    </div>
                    <span className="text-xs font-semibold text-pulse-400">
                      {replyCount} {replyCount === 1 ? 'reply' : 'replies'}
                    </span>
                    {lastReplyAt && (
                      <span className="text-[10px] text-dark-600 group-hover/thread:text-dark-400 transition-colors">
                        Last reply {formatDistanceToNow(new Date(lastReplyAt), { addSuffix: true })}
                      </span>
                    )}
                    <span className="ml-auto text-[10px] text-dark-700 group-hover/thread:text-dark-500 transition-colors flex-shrink-0">
                      View thread
                    </span>
                  </button>

                  {/* Expandable inline thread */}
                  <div className="mt-1">
                    <button
                      onClick={() => setThreadExpanded(!threadExpanded)}
                      className="text-[10px] text-dark-600 hover:text-dark-400 transition-colors"
                    >
                      {threadExpanded ? '▴ collapse inline' : '▾ expand inline'}
                    </button>
                  </div>
                  <AnimatePresence>
                    {threadExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-2"
                      >
                        <ThreadInline parentMessage={message} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })()}

            {!message.thread_id && message.thread_count === 0 && (
              <div className="message-actions mt-0.5">
                <button
                  onClick={() => setActiveThread(message.id)}
                  className="text-xs text-dark-600 hover:text-dark-400 transition-colors"
                >
                  Reply in thread
                </button>
              </div>
            )}
          </div>
        </div>

        {/* DM Read Receipt */}
        {readReceipt && message.id === readReceipt.lastReadMessageId && (
          <div className="flex items-center justify-end gap-1 mt-1 pr-1">
            {readReceipt.userAvatarUrl ? (
              <img
                src={readReceipt.userAvatarUrl}
                alt={readReceipt.userDisplayName || 'User'}
                className="w-4 h-4 rounded-full object-cover"
              />
            ) : (
              <div className="w-4 h-4 rounded-full bg-gradient-to-br from-pulse-500/60 to-violet-600/60 flex items-center justify-center text-[7px] font-bold text-white">
                {readReceipt.userDisplayName?.[0]?.toUpperCase() || '?'}
              </div>
            )}
            <span className="text-[10px] text-dark-600">Seen</span>
          </div>
        )}

        {/* Action toolbar */}
        <AnimatePresence>
          {showActions && !editing && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.1 }}
              className="absolute right-4 -top-3 flex items-center gap-0.5 bg-dark-900 border border-dark-700 rounded-xl px-1.5 py-1 shadow-lg z-10"
            >
              {/* Quick reactions */}
              {['👍','❤️','😂','🎉'].map(emoji => (
                <button key={emoji} onClick={() => handleReaction(emoji)}
                  className="w-7 h-7 rounded-lg hover:bg-dark-800 flex items-center justify-center text-sm transition-all">
                  {emoji}
                </button>
              ))}
              {/* Full emoji picker */}
              <div className="relative">
                <button
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                  className="w-7 h-7 rounded-lg hover:bg-dark-800 flex items-center justify-center text-dark-500 hover:text-dark-200 transition-all text-sm"
                  title="Add reaction"
                >
                  😊
                </button>
                <AnimatePresence>
                  {showEmojiPicker && (
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      className="absolute top-full right-0 mt-1 z-30"
                    >
                      <EmojiPicker onSelect={handleReaction} onClose={() => setShowEmojiPicker(false)} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="w-px h-4 bg-dark-700 mx-0.5" />
              {/* Reply */}
              <button onClick={() => setActiveThread(message.id)}
                className="w-7 h-7 rounded-lg hover:bg-dark-800 flex items-center justify-center text-dark-500 hover:text-dark-200 transition-all"
                title="Reply in thread">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                </svg>
              </button>
              {/* Forward */}
              <button onClick={() => setShowForward(true)}
                className="w-7 h-7 rounded-lg hover:bg-dark-800 flex items-center justify-center text-dark-500 hover:text-dark-200 transition-all"
                title="Forward message">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </button>
              {/* Save */}
              <button
                onClick={async () => {
                  const res = await api.post(`/messages/${message.id}/save`).catch(() => null);
                  if (res) {
                    setIsSaved(res.data.data?.saved ?? !isSaved);
                    toast.success(res.data.data?.saved ? 'Saved' : 'Removed from saved');
                  }
                }}
                className={`w-7 h-7 rounded-lg hover:bg-dark-800 flex items-center justify-center transition-all ${isSaved ? 'text-amber-400' : 'text-dark-500 hover:text-dark-200'}`}
                title={isSaved ? 'Remove from saved' : 'Save message'}
              >
                <svg className="w-3.5 h-3.5" fill={isSaved ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                </svg>
              </button>
              {/* Pin */}
              <button onClick={handlePin}
                className={`w-7 h-7 rounded-lg hover:bg-dark-800 flex items-center justify-center text-sm transition-all ${message.is_pinned ? 'text-amber-400' : 'text-dark-500 hover:text-dark-200'}`}
                title={message.is_pinned ? 'Unpin' : 'Pin'}>
                📌
              </button>
              {/* Create Task with AI */}
              <button
                onClick={async () => {
                  if (aiTaskLoading) return;
                  setAiTaskLoading(true);
                  try {
                    const res = await api.post('/ai/parse-task', { text: message.content });
                    setAiTaskDraft(res.data.data);
                  } catch (err: unknown) {
                    const axiosErr = err as { response?: { status: number } };
                    if (axiosErr?.response?.status === 503) {
                      // AI unavailable — plain create
                      await api.post(`/messages/${message.id}/task`).catch(() => {});
                      toast.success('Task created from message');
                    } else {
                      toast.error('Failed to parse task');
                    }
                  } finally {
                    setAiTaskLoading(false);
                  }
                }}
                className="w-7 h-7 rounded-lg hover:bg-dark-800 flex items-center justify-center text-dark-500 hover:text-dark-200 transition-all"
                title="Create task with AI"
              >
                {aiTaskLoading
                  ? <span className="animate-spin text-xs">⟳</span>
                  : <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
                }
              </button>
              {/* Edit */}
              {isOwn && (
                <button onClick={() => { setEditing(true); setEditContent(message.content); }}
                  className="w-7 h-7 rounded-lg hover:bg-dark-800 flex items-center justify-center text-dark-500 hover:text-dark-200 transition-all"
                  title="Edit">
                  ✏️
                </button>
              )}
              {/* Delete */}
              {(isOwn || ['admin', 'owner'].includes(user?.role || '')) && (
                <button onClick={handleDelete}
                  className="w-7 h-7 rounded-lg hover:bg-red-500/10 flex items-center justify-center text-dark-500 hover:text-red-400 transition-all"
                  title="Delete">
                  🗑️
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Forward modal */}
      <AnimatePresence>
        {showForward && (
          <ForwardMessageModal
            message={{ id: message.id, content: message.content, display_name: message.display_name }}
            onClose={() => setShowForward(false)}
          />
        )}
      </AnimatePresence>

      {/* AI task draft preview */}
      <AnimatePresence>
        {aiTaskDraft && (
          <motion.div
            initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
            className="ml-10 mt-1 mb-2 bg-dark-800 border border-dark-700 rounded-lg p-3 text-sm max-w-lg"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-dark-400">✨ Task preview</span>
              <button onClick={() => setAiTaskDraft(null)} className="text-dark-600 hover:text-dark-300 text-xs">✕</button>
            </div>
            <p className="font-medium text-dark-100 mb-1">{String(aiTaskDraft.title ?? '')}</p>
            {!!aiTaskDraft.description && <p className="text-xs text-dark-400 mb-2">{String(aiTaskDraft.description)}</p>}
            <div className="flex flex-wrap gap-1.5 mb-3">
              {!!aiTaskDraft.dueDate && <span className="text-xs px-1.5 py-0.5 bg-dark-700 rounded text-dark-300">📅 {String(aiTaskDraft.dueDate)}</span>}
              {!!aiTaskDraft.priority && String(aiTaskDraft.priority) !== 'medium' && <span className="text-xs px-1.5 py-0.5 bg-dark-700 rounded text-dark-300">⚡ {String(aiTaskDraft.priority)}</span>}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setAiTaskDraft(null)} className="text-xs text-dark-400 hover:text-dark-200 px-2 py-1">Dismiss</button>
              <button
                disabled={creatingTask}
                onClick={async () => {
                  setCreatingTask(true);
                  try {
                    const wsRes = await api.get('/workspaces/me').catch(() => null);
                    const wid = wsRes?.data?.data?.id;
                    let boardId: string | undefined; let groupId: string | undefined;
                    if (wid) {
                      const sp = await api.get(`/spaces?workspace_id=${wid}`).catch(() => null);
                      const boards = (sp?.data?.data || []).flatMap((s: { boards: Array<{ id: string; is_default: boolean }> }) => s.boards || []);
                      const b = boards.find((x: { is_default: boolean }) => x.is_default) || boards[0];
                      if (b) {
                        boardId = b.id;
                        const br = await api.get(`/boards/${boardId}`).catch(() => null);
                        groupId = br?.data?.data?.groups?.[0]?.id;
                      }
                    }
                    if (!boardId || !groupId) { toast.error('No board found'); return; }
                    await api.post('/tasks', { board_id: boardId, group_id: groupId, title: aiTaskDraft.title, description: aiTaskDraft.description, due_date: aiTaskDraft.dueDate, priority: aiTaskDraft.priority || 'medium', assignee_ids: aiTaskDraft.assigneeIds || [], tag_ids: aiTaskDraft.tagIds || [] });
                    toast.success('Task created!');
                    setAiTaskDraft(null);
                  } catch { toast.error('Failed to create task'); }
                  finally { setCreatingTask(false); }
                }}
                className="text-xs bg-pulse-600 hover:bg-pulse-500 disabled:opacity-50 text-white px-3 py-1 rounded-lg"
              >
                {creatingTask ? 'Creating...' : 'Create Task'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
