import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import api from '../../services/api';
import wsClient from '../../services/websocket';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useAuthStore } from '../../stores/authStore';
import SlashCommandPicker, { executeSlashCommand, SlashCommand, SLASH_COMMANDS } from './SlashCommands';
import EmojiPicker from '../common/EmojiPicker';
import GifPicker from '../common/GifPicker';


interface UploadedFile {
  id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  storage_url: string;
}

interface MentionUser {
  id: string;
  display_name: string;
  username?: string;
  presence: string;
  avatar_url?: string;
}

interface Props {
  channelId: string;
  channelName: string;
  threadId?: string;
  placeholder?: string;
  onMessageSent?: () => void;
  onShowShortcuts?: () => void;
  onMuteChannel?: (muted: boolean) => void;
  onSetTopic?: (topic: string) => void;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1048576).toFixed(1)}MB`;
}

const PRESENCE_COLORS: Record<string, string> = {
  online: 'bg-emerald-400',
  away: 'bg-amber-400',
  dnd: 'bg-red-500',
  offline: 'bg-dark-600',
};

export default function MessageInput({
  channelId, channelName, threadId, placeholder, onMessageSent,
  onShowShortcuts, onMuteChannel, onSetTopic,
}: Props) {
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showGif, setShowGif] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);

  // Voice recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [scheduledAt, setScheduledAt] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  // @mention autocomplete
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionStart, setMentionStart] = useState(-1);
  const [mentionUsers, setMentionUsers] = useState<MentionUser[]>([]);
  const [mentionIndex, setMentionIndex] = useState(0);

  // Slash command picker
  const [slashQuery, setSlashQuery] = useState<string | null>(null);

  // /task AI parse state
  const [taskDraft, setTaskDraft] = useState<Record<string, unknown> | null>(null);
  const [taskDraftLoading, setTaskDraftLoading] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mentionDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { members } = useWorkspaceStore();
  const { user } = useAuthStore();

  // Load draft on channel switch
  useEffect(() => {
    setContent('');
    setMentionStart(-1);
    setMentionUsers([]);
    setSlashQuery(null);
    if (!channelId) return;
    api.get('/messages/drafts')
      .then(r => {
        const drafts: { channel_id: string; content: string; thread_id?: string }[] = r.data.data || [];
        const match = drafts.find(d => d.channel_id === channelId && !d.thread_id === !threadId);
        if (match?.content) setContent(match.content);
      })
      .catch(() => {});
  }, [channelId, threadId]);

  // Autosave draft (debounced)
  useEffect(() => {
    if (draftDebounceRef.current) clearTimeout(draftDebounceRef.current);
    if (!channelId) return;
    if (content.trim()) {
      draftDebounceRef.current = setTimeout(() => {
        api.put('/messages/drafts', {
          channel_id: channelId,
          content: content.trim(),
          thread_id: threadId || null,
        }).catch(() => {});
      }, 800);
    }
    return () => {
      if (draftDebounceRef.current) clearTimeout(draftDebounceRef.current);
    };
  }, [content, channelId, threadId]);

  // Filter members for @mention autocomplete
  useEffect(() => {
    if (mentionStart === -1 || mentionQuery === null) {
      setMentionUsers([]);
      return;
    }
    if (mentionDebounceRef.current) clearTimeout(mentionDebounceRef.current);
    mentionDebounceRef.current = setTimeout(() => {
      const q = mentionQuery.toLowerCase();
      const filtered = members
        .filter(m => m.id !== user?.id)
        .filter(m => m.display_name.toLowerCase().includes(q))
        .slice(0, 6) as MentionUser[];
      setMentionUsers(filtered);
      setMentionIndex(0);
    }, 100);
  }, [mentionQuery, mentionStart, members, user?.id]);

  const lastTypingSentRef = useRef<number>(0);

  const handleTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSentRef.current < 2000) return;
    lastTypingSentRef.current = now;
    wsClient.send('typing', { channel_id: channelId });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
  }, [channelId]);

  const insertText = (before: string, after = '') => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = content.slice(start, end);
    const newContent = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(newContent);
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(start + before.length, end + before.length);
    }, 0);
  };

  const insertMention = (member: MentionUser) => {
    const ta = textareaRef.current;
    if (!ta || mentionStart === -1) return;
    const before = content.slice(0, mentionStart);
    const after = content.slice(ta.selectionStart);
    const mention = `@[${member.display_name}](${member.id}) `;
    const newContent = before + mention + after;
    setContent(newContent);
    setMentionStart(-1);
    setMentionUsers([]);
    setTimeout(() => {
      ta.focus();
      const pos = before.length + mention.length;
      ta.setSelectionRange(pos, pos);
    }, 0);
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setContent(val);

    const cursor = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursor);

    // Slash command detection: / at position 0 with no space yet
    if (val.startsWith('/') && !val.includes(' ')) {
      setSlashQuery(val.slice(1));
      setMentionStart(-1);
      setMentionUsers([]);
      return;
    } else {
      setSlashQuery(null);
    }

    // @mention detection
    const mentionMatch = textBeforeCursor.match(/@([^@\s]*)$/);
    if (mentionMatch) {
      setMentionStart(cursor - mentionMatch[0].length);
      setMentionQuery(mentionMatch[1]);
    } else {
      setMentionStart(-1);
      setMentionUsers([]);
    }
  };

  const handleSlashSelect = (cmd: SlashCommand, _args: string) => {
    setSlashQuery(null);
    if (!cmd.args) {
      // Execute immediately
      executeSlashCommand(`/${cmd.name}`, channelId, {
        setContent,
        sendMessage: (text) => sendRaw(text),
        onMuteChannel: (muted) => onMuteChannel?.(muted),
        onSetTopic: (topic) => onSetTopic?.(topic),
        showShortcuts: () => onShowShortcuts?.(),
      });
    } else {
      // Fill command, let user type args
      setContent(`/${cmd.name} `);
      setTimeout(() => textareaRef.current?.focus(), 0);
    }
  };

  const sendRaw = (text: string) => {
    api.post(`/channels/${channelId}/messages`, {
      content: text,
      thread_id: threadId || undefined,
    }).catch(() => toast.error('Failed to send message'));
  };

  const deleteDraft = () => {
    api.delete(`/messages/drafts/${channelId}`).catch(() => {});
  };

  const uploadFiles = async (files: File[]) => {
    if (!files.length) return;
    setUploading(true);
    try {
      const form = new FormData();
      files.forEach(f => form.append('files', f));
      form.append('channelId', channelId);
      const res = await api.post('/files/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setUploadedFiles(prev => [...prev, ...res.data.data]);
    } catch {
      toast.error('Failed to upload file');
    } finally {
      setUploading(false);
    }
  };

  const removeFile = (id: string) => setUploadedFiles(prev => prev.filter(f => f.id !== id));

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      recorder.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const ext = mimeType.includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `voice-message.${ext}`, { type: mimeType });
        await uploadFiles([file]);
      };
      recorder.start(250);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => setRecordingSeconds(s => s + 1), 1000);
    } catch {
      toast.error('Microphone access denied');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    audioChunksRef.current = [];
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  const formatRecordingTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  const handleSend = async (scheduleAt?: string) => {
    const trimmed = content.trim();
    if (!trimmed && !uploadedFiles.length) return;

    // /task [description] — AI parse
    if (!scheduleAt && trimmed.startsWith('/task ')) {
      const description = trimmed.slice(6).trim();
      if (description) {
        setContent('');
        setTaskDraftLoading(true);
        try {
          const res = await api.post('/ai/parse-task', { text: description });
          setTaskDraft(res.data.data as Record<string, unknown>);
        } catch (err: unknown) {
          const e = err as { response?: { status?: number; data?: { aiUnavailable?: boolean } } };
          if (e.response?.status === 503 || e.response?.data?.aiUnavailable) {
            // Fallback: create task with just title
            setTaskDraft({ title: description });
          } else {
            toast.error('Failed to parse task');
          }
        } finally {
          setTaskDraftLoading(false);
        }
        return;
      }
    }

    // If it's a slash command, execute it instead of sending
    if (!scheduleAt && trimmed.startsWith('/')) {
      const handled = await executeSlashCommand(trimmed, channelId, {
        setContent,
        sendMessage: (text) => sendRaw(text),
        onMuteChannel: (muted) => onMuteChannel?.(muted),
        onSetTopic: (topic) => onSetTopic?.(topic),
        showShortcuts: () => onShowShortcuts?.(),
      });
      if (handled) { deleteDraft(); return; }
    }

    setSending(true);
    try {
      if (scheduleAt) {
        await api.post('/messages/scheduled', {
          channel_id: channelId,
          content: trimmed || `[${uploadedFiles.map(f => f.original_filename).join(', ')}]`,
          scheduled_at: scheduleAt,
          thread_id: threadId || undefined,
        });
        toast.success('Message scheduled');
        setShowSchedule(false);
        setScheduledAt('');
      } else {
        await api.post(`/channels/${channelId}/messages`, {
          content: trimmed || `[${uploadedFiles.map(f => f.original_filename).join(', ')}]`,
          thread_id: threadId || undefined,
          file_ids: uploadedFiles.map(f => f.id),
        });
      }
      setContent('');
      setUploadedFiles([]);
      deleteDraft();
      onMessageSent?.();
    } catch {
      toast.error('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Slash picker is active — let its window listener handle Arrow/Enter/Tab/Esc
    if (slashQuery !== null) {
      if (['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
        e.preventDefault();
        return;
      }
    }

    // @mention navigation
    if (mentionUsers.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMentionIndex(i => Math.min(i + 1, mentionUsers.length - 1)); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMentionIndex(i => Math.max(i - 1, 0)); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insertMention(mentionUsers[mentionIndex]); return; }
      if (e.key === 'Escape') { e.preventDefault(); setMentionStart(-1); setMentionUsers([]); return; }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
      return;
    }
    handleTyping();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) uploadFiles(files);
  };

  const canSend = (content.trim() || uploadedFiles.length > 0) && !sending && !uploading;
  const minSchedule = new Date(Date.now() + 60000).toISOString().slice(0, 16);

  const handleCreateTask = async () => {
    if (!taskDraft) return;
    try {
      // Find the default board + its first group
      const workspaceRes = await api.get('/workspaces/me').catch(() => null);
      const workspaceId = workspaceRes?.data?.data?.id;
      let boardId: string | undefined;
      let groupId: string | undefined;

      if (workspaceId) {
        const spacesRes = await api.get(`/spaces?workspace_id=${workspaceId}`).catch(() => null);
        const spaces = spacesRes?.data?.data || [];
        const allBoards: Array<{ id: string; is_default: boolean }> = spaces.flatMap(
          (s: { boards: Array<{ id: string; is_default: boolean }> }) => s.boards || []
        );
        const defaultBoard = allBoards.find(b => b.is_default) || allBoards[0];
        if (defaultBoard) {
          boardId = defaultBoard.id;
          const boardRes = await api.get(`/boards/${boardId}`).catch(() => null);
          groupId = boardRes?.data?.data?.groups?.[0]?.id;
        }
      }

      if (!boardId || !groupId) {
        toast.error('No board found — create a board in Projects first');
        return;
      }

      await api.post('/tasks', {
        board_id: boardId,
        group_id: groupId,
        title: taskDraft.title,
        description: taskDraft.description,
        due_date: taskDraft.dueDate,
        priority: taskDraft.priority || 'medium',
        assignee_ids: taskDraft.assigneeIds || [],
        tag_ids: taskDraft.tagIds || [],
      });
      toast.success('Task created!');
      setTaskDraft(null);
    } catch {
      toast.error('Failed to create task — please use the Projects board');
      setTaskDraft(null);
    }
  };

  return (
    <div className="px-4 pb-4 relative">
      {/* /task draft preview */}
      <AnimatePresence>
        {(taskDraft || taskDraftLoading) && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="mb-2 p-3 bg-dark-800 border border-pulse-500/40 rounded-xl text-xs"
          >
            {taskDraftLoading ? (
              <div className="flex items-center gap-2 text-dark-400">
                <div className="animate-spin w-3 h-3 border border-pulse-500 border-t-transparent rounded-full" />
                Parsing task with AI...
              </div>
            ) : taskDraft && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-pulse-400">✨ Create Task</span>
                  <button onClick={() => setTaskDraft(null)} className="text-dark-500 hover:text-dark-300">✕</button>
                </div>
                <div className="space-y-1 text-dark-300">
                  <p><span className="text-dark-500">Title:</span> {String(taskDraft.title || '')}</p>
                  {!!taskDraft.priority && <p><span className="text-dark-500">Priority:</span> {String(taskDraft.priority)}</p>}
                  {!!taskDraft.dueDate && <p><span className="text-dark-500">Due:</span> {String(taskDraft.dueDate)}</p>}
                  {Array.isArray(taskDraft.assigneeIds) && taskDraft.assigneeIds.length > 0 && (
                    <p><span className="text-dark-500">Assignees:</span> {taskDraft.assigneeIds.length} selected</p>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button onClick={() => setTaskDraft(null)} className="text-dark-500 hover:text-dark-300 px-2 py-1">Discard</button>
                  <button
                    onClick={handleCreateTask}
                    className="bg-pulse-600 hover:bg-pulse-500 text-white px-3 py-1 rounded-lg transition-colors"
                  >
                    Create Task
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slash command picker */}
      <AnimatePresence>
        {slashQuery !== null && (
          <SlashCommandPicker
            key="slash"
            query={slashQuery}
            channelId={channelId}
            onSelect={handleSlashSelect}
            onDismiss={() => setSlashQuery(null)}
          />
        )}
      </AnimatePresence>

      {/* @mention autocomplete */}
      <AnimatePresence>
        {mentionUsers.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            className="absolute bottom-full left-4 right-4 mb-2 bg-dark-900 border border-dark-700 rounded-xl shadow-2xl overflow-hidden z-30"
          >
            <div className="px-3 py-1.5 border-b border-dark-800">
              <span className="text-[10px] text-dark-500 font-semibold uppercase tracking-wider">Mention someone</span>
            </div>
            {mentionUsers.map((m, i) => (
              <button
                key={m.id}
                onClick={() => insertMention(m)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                  i === mentionIndex ? 'bg-pulse-500/10 text-white' : 'text-dark-300 hover:bg-dark-800'
                }`}
              >
                <div className="relative flex-shrink-0">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-pulse-500/40 to-violet-600/40 flex items-center justify-center text-xs font-bold text-white">
                    {m.display_name[0]?.toUpperCase()}
                  </div>
                  <span className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border-2 border-dark-900 ${PRESENCE_COLORS[m.presence] || 'bg-dark-600'}`} />
                </div>
                <div>
                  <span className="text-sm font-semibold">{m.display_name}</span>
                  {m.username && <span className="text-xs text-dark-500 ml-1.5">@{m.username}</span>}
                </div>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div
        className={`bg-dark-800 border rounded-xl transition-all duration-200 relative ${
          dragOver ? 'border-pulse-500/60 bg-pulse-500/5' :
          content ? 'border-dark-600' : 'border-dark-700'
        } focus-within:border-pulse-500/40`}
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {dragOver && (
          <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-pulse-500/10 border-2 border-dashed border-pulse-500/50 z-10 pointer-events-none">
            <div className="text-pulse-400 text-sm font-semibold">Drop files to attach</div>
          </div>
        )}

        {/* Formatting toolbar */}
        <div className="flex items-center gap-0.5 px-3 pt-2.5">
          {[
            { label: 'B', action: () => insertText('**', '**'), title: 'Bold (select text first)', className: 'font-black' },
            { label: 'I', action: () => insertText('*', '*'), title: 'Italic', className: 'italic' },
            { label: '<>', action: () => insertText('`', '`'), title: 'Inline code', className: 'font-mono text-[11px]' },
            { label: '{ }', action: () => insertText('```\n', '\n```'), title: 'Code block', className: 'font-mono text-[9px]' },
            { label: '"', action: () => insertText('> '), title: 'Blockquote', className: 'font-serif text-base leading-none' },
          ].map(btn => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.action}
              title={btn.title}
              className={`w-7 h-6 rounded flex items-center justify-center text-xs text-dark-600 hover:text-dark-300 hover:bg-dark-700 transition-all ${btn.className}`}
            >
              {btn.label}
            </button>
          ))}
          <div className="w-px h-4 bg-dark-700 mx-1" />
          <button
            type="button"
            onClick={() => { insertText('@'); textareaRef.current?.focus(); }}
            title="Mention someone"
            className="w-7 h-6 rounded flex items-center justify-center text-xs font-bold text-dark-600 hover:text-pulse-400 hover:bg-dark-700 transition-all"
          >
            @
          </button>
          <button
            type="button"
            onClick={() => { setContent('/'); setSlashQuery(''); textareaRef.current?.focus(); }}
            title="Slash commands"
            className="w-7 h-6 rounded flex items-center justify-center text-xs font-bold text-dark-600 hover:text-pulse-400 hover:bg-dark-700 transition-all font-mono"
          >
            /
          </button>
        </div>

        {/* Uploaded file previews */}
        {uploadedFiles.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-2">
            {uploadedFiles.map(f => (
              <div key={f.id} className="flex items-center gap-1.5 bg-dark-700 border border-dark-600 rounded-lg px-2 py-1.5 max-w-[200px]">
                <span className="text-sm">
                  {f.mime_type.startsWith('image/') ? '🖼' :
                   f.mime_type === 'application/pdf' ? '📄' :
                   f.mime_type.includes('video') ? '🎥' : '📎'}
                </span>
                <div className="min-w-0">
                  <div className="text-xs text-dark-300 font-medium truncate">{f.original_filename}</div>
                  <div className="text-[10px] text-dark-600">{formatBytes(f.size_bytes)}</div>
                </div>
                <button onClick={() => removeFile(f.id)} className="text-dark-600 hover:text-dark-300 ml-1 flex-shrink-0">×</button>
              </div>
            ))}
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={content}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={uploadedFiles.length ? 'Add a message (optional)...' : placeholder || `Message #${channelName}`}
          rows={Math.min(Math.max(content.split('\n').length, 1), 8)}
          className="w-full bg-transparent px-3 py-2 text-sm text-dark-100 placeholder-dark-600
            focus:outline-none resize-none leading-relaxed"
          style={{ minHeight: '36px', maxHeight: '200px' }}
        />

        {/* Voice recording overlay */}
        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="absolute bottom-full left-4 right-4 mb-2 bg-dark-900 border border-red-500/40 rounded-xl px-4 py-3 flex items-center gap-3 z-20 shadow-xl"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse flex-shrink-0" />
              <span className="text-sm font-semibold text-red-400">Recording</span>
              <span className="text-sm text-dark-400 font-mono">{formatRecordingTime(recordingSeconds)}</span>
              <div className="flex items-center gap-2 ml-auto">
                <button onClick={cancelRecording} className="text-xs text-dark-500 hover:text-dark-300 px-2 py-1 rounded hover:bg-dark-800 transition-colors">
                  Cancel
                </button>
                <button onClick={stopRecording} className="text-xs font-semibold text-white bg-red-500 hover:bg-red-600 px-3 py-1 rounded-lg transition-colors">
                  Send
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom toolbar */}
        <div className="flex items-center justify-between px-3 pb-2.5">
          <div className="flex items-center gap-1">
            {/* Emoji */}
            <div className="relative">
              <button type="button" onClick={() => { setShowEmoji(!showEmoji); setShowGif(false); }}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-dark-500 hover:text-dark-200 hover:bg-dark-700 transition-all text-base"
                title="Emoji">
                😊
              </button>
              <AnimatePresence>
                {showEmoji && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                    className="absolute bottom-full left-0 mb-2 z-20"
                  >
                    <EmojiPicker
                      onSelect={e => { setContent(c => c + e); setShowEmoji(false); textareaRef.current?.focus(); }}
                      onClose={() => setShowEmoji(false)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* GIF picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => { setShowGif(!showGif); setShowEmoji(false); }}
                title="Send a GIF"
                className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold transition-all ${
                  showGif ? 'text-pulse-300 bg-pulse-500/15' : 'text-dark-500 hover:text-dark-200 hover:bg-dark-700'
                }`}
              >
                GIF
              </button>
              <AnimatePresence>
                {showGif && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                    className="absolute bottom-full left-0 mb-2 z-20"
                  >
                    <GifPicker
                      onSelect={gif => {
                        setShowGif(false);
                        // Send GIF as a message immediately
                        api.post(`/channels/${channelId}/messages`, {
                          content: gif.url,
                          thread_id: threadId || undefined,
                        }).catch(() => toast.error('Failed to send GIF'));
                        onMessageSent?.();
                      }}
                      onClose={() => setShowGif(false)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Voice message */}
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={uploading}
              title={isRecording ? 'Stop recording' : 'Voice message'}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                isRecording
                  ? 'text-red-400 bg-red-500/15 animate-pulse'
                  : 'text-dark-500 hover:text-dark-200 hover:bg-dark-700'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill={isRecording ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </button>

            {/* File attachment */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                uploading ? 'text-pulse-400 animate-pulse' : 'text-dark-500 hover:text-dark-200 hover:bg-dark-700'
              }`}
              title="Attach file (or drag & drop)"
            >
              {uploading ? (
                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={e => { if (e.target.files) uploadFiles(Array.from(e.target.files)); e.target.value = ''; }}
            />

            {/* Schedule send */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSchedule(!showSchedule)}
                title="Schedule message"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-dark-500 hover:text-dark-200 hover:bg-dark-700 transition-all"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>
              <AnimatePresence>
                {showSchedule && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                    className="absolute bottom-full left-0 mb-2 bg-dark-900 border border-dark-700 rounded-xl p-3 shadow-xl z-20 w-64"
                  >
                    <p className="text-xs font-semibold text-dark-300 mb-2">Schedule message</p>
                    <input
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={e => setScheduledAt(e.target.value)}
                      min={minSchedule}
                      className="input-dark w-full text-xs mb-2"
                    />
                    <button
                      onClick={() => scheduledAt && handleSend(scheduledAt)}
                      disabled={!scheduledAt || !content.trim()}
                      className="btn-primary w-full text-xs py-1.5 disabled:opacity-50"
                    >
                      Schedule
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Send */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-dark-700">⇧⏎ new line</span>
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!canSend}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all
                ${canSend
                  ? 'bg-pulse-500 text-white hover:bg-pulse-600 shadow-lg shadow-pulse-500/25'
                  : 'bg-dark-700 text-dark-600 cursor-not-allowed'
                }`}
              title="Send (Enter)"
            >
              {sending ? (
                <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
              ) : (
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
