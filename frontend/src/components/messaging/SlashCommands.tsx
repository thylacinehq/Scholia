import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import toast from 'react-hot-toast';

export interface SlashCommand {
  name: string;
  description: string;
  args?: string;
  icon: string;
}

export const SLASH_COMMANDS: SlashCommand[] = [
  { name: 'status', args: '[emoji] [text]', description: 'Set your status', icon: '😊' },
  { name: 'away', description: 'Set yourself as away', icon: '🌙' },
  { name: 'online', description: 'Set yourself as online', icon: '🟢' },
  { name: 'dnd', args: '[minutes]', description: 'Enable Do Not Disturb', icon: '🔴' },
  { name: 'mute', description: 'Mute this channel', icon: '🔇' },
  { name: 'unmute', description: 'Unmute this channel', icon: '🔔' },
  { name: 'topic', args: '[text]', description: 'Set channel topic', icon: '📌' },
  { name: 'remind', args: '[time] [message]', description: 'Set a reminder (e.g. /remind 30m check PR)', icon: '⏰' },
  { name: 'shrug', description: 'Append ¯\\_(ツ)_/¯', icon: '🤷' },
  { name: 'me', args: '[action]', description: 'Action message (e.g. /me waves hello)', icon: '✋' },
  { name: 'shortcuts', description: 'Show keyboard shortcuts', icon: '⌨️' },
  { name: 'poll', args: '"Question" "Option 1" "Option 2"', description: 'Create a poll', icon: '📊' },
  { name: 'task', args: '[description] [@assignee] [due date] [#tag]', description: 'Create a task with AI (e.g. /task buy domain by friday @sara)', icon: '✅' },
  { name: 'zoom', args: '[topic]', description: 'Start a Zoom meeting and share the link', icon: '📹' },
  { name: 'meet', args: '[topic]', description: 'Start an instant video call (Jitsi — no account needed)', icon: '🎥' },
  { name: 'gmeet', args: '[topic]', description: 'Start a Google Meet call', icon: '📹' },
];

interface Props {
  query: string;
  channelId: string;
  onSelect: (command: SlashCommand, args: string) => void;
  onDismiss: () => void;
}

export default function SlashCommandPicker({ query, channelId, onSelect, onDismiss }: Props) {
  const [index, setIndex] = useState(0);
  const filtered = SLASH_COMMANDS.filter(c => c.name.startsWith(query.toLowerCase()));

  useEffect(() => { setIndex(0); }, [query]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!filtered.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(i + 1, filtered.length - 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(i - 1, 0)); }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); onSelect(filtered[index], ''); }
      if (e.key === 'Escape') { e.preventDefault(); onDismiss(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [filtered, index, onSelect, onDismiss]);

  if (!filtered.length) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 4 }}
      className="absolute bottom-full left-0 right-0 mb-2 bg-dark-900 border border-dark-700 rounded-xl shadow-2xl overflow-hidden z-30"
    >
      <div className="px-3 py-1.5 border-b border-dark-800">
        <span className="text-[10px] text-dark-500 font-semibold uppercase tracking-wider">Commands</span>
      </div>
      {filtered.map((cmd, i) => (
        <button
          key={cmd.name}
          onClick={() => onSelect(cmd, '')}
          className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${
            i === index ? 'bg-pulse-500/10' : 'hover:bg-dark-800'
          }`}
        >
          <span className="text-lg w-6 text-center flex-shrink-0">{cmd.icon}</span>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold text-white">/{cmd.name}</span>
              {cmd.args && <span className="text-xs text-dark-400 font-mono">{cmd.args}</span>}
            </div>
            <p className="text-xs text-dark-500">{cmd.description}</p>
          </div>
        </button>
      ))}
    </motion.div>
  );
}

// Execute a slash command and return the result
export async function executeSlashCommand(
  input: string,
  channelId: string,
  handlers: {
    setContent: (v: string) => void;
    sendMessage: (content: string) => void;
    onMuteChannel: (muted: boolean) => void;
    onSetTopic: (topic: string) => void;
    showShortcuts: () => void;
  }
): Promise<boolean> {
  const parts = input.slice(1).split(' ');
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1).join(' ').trim();

  const { setContent, sendMessage, onMuteChannel, onSetTopic, showShortcuts } = handlers;

  switch (cmd) {
    case 'status': {
      const emojiMatch = args.match(/^(\p{Emoji_Presentation}|\p{Extended_Pictographic})\s*(.*)/u);
      const emoji = emojiMatch ? emojiMatch[1] : undefined;
      const text = emojiMatch ? emojiMatch[2] : args;
      try {
        await api.patch('/users/me', { status_emoji: emoji || null, status_text: text || null });
        toast.success(`Status set: ${emoji || ''} ${text}`);
      } catch { toast.error('Failed to set status'); }
      setContent('');
      return true;
    }
    case 'away':
    case 'online':
    case 'dnd': {
      const presence = cmd === 'dnd' ? 'dnd' : cmd === 'away' ? 'away' : 'online';
      try {
        await api.patch('/users/me', { presence });
        toast.success(`Presence set to ${presence}`);
      } catch { toast.error('Failed to update presence'); }
      setContent('');
      return true;
    }
    case 'mute': {
      try {
        await api.patch(`/channels/${channelId}/notifications`, { is_muted: true });
        onMuteChannel(true);
        toast.success('Channel muted');
      } catch { toast.error('Failed to mute channel'); }
      setContent('');
      return true;
    }
    case 'unmute': {
      try {
        await api.patch(`/channels/${channelId}/notifications`, { is_muted: false });
        onMuteChannel(false);
        toast.success('Channel unmuted');
      } catch { toast.error('Failed to unmute channel'); }
      setContent('');
      return true;
    }
    case 'topic': {
      if (!args) { toast.error('Provide a topic: /topic Your topic here'); return true; }
      try {
        await api.patch(`/channels/${channelId}/topic`, { topic: args });
        onSetTopic(args);
        toast.success('Topic updated');
      } catch { toast.error('Failed to set topic'); }
      setContent('');
      return true;
    }
    case 'remind': {
      // Parse: /remind 30m message or /remind 2h message
      const timeMatch = args.match(/^(\d+)(m|h|d)\s*(.*)/i);
      if (!timeMatch) { toast.error('Format: /remind 30m Your reminder text'); return true; }
      const amount = parseInt(timeMatch[1]);
      const unit = timeMatch[2].toLowerCase();
      const note = timeMatch[3] || 'Reminder';
      const ms = unit === 'm' ? amount * 60000 : unit === 'h' ? amount * 3600000 : amount * 86400000;
      const remindAt = new Date(Date.now() + ms).toISOString();
      try {
        await api.post('/messages/reminders', { channel_id: channelId, note, remind_at: remindAt });
        const label = unit === 'm' ? `${amount} min` : unit === 'h' ? `${amount}h` : `${amount}d`;
        toast.success(`Reminder set for ${label} from now`);
      } catch { toast.error('Failed to set reminder'); }
      setContent('');
      return true;
    }
    case 'shrug': {
      const text = args ? `${args} ¯\\_(ツ)_/¯` : '¯\\_(ツ)_/¯';
      sendMessage(text);
      setContent('');
      return true;
    }
    case 'me': {
      if (!args) return true;
      sendMessage(`_${args}_`);
      setContent('');
      return true;
    }
    case 'shortcuts': {
      showShortcuts();
      setContent('');
      return true;
    }
    case 'poll': {
      // Parse: /poll "Question" "Option 1" "Option 2" ...
      const matches = [...args.matchAll(/"([^"]+)"/g)].map(m => m[1]);
      if (matches.length < 3) {
        toast.error('Format: /poll "Question" "Option 1" "Option 2"');
        return true;
      }
      const [question, ...options] = matches;
      try {
        await api.post(`/polls/channels/${channelId}`, { question, options });
        toast.success('Poll created');
      } catch { toast.error('Failed to create poll'); }
      setContent('');
      return true;
    }
    case 'zoom': {
      const topic = args || 'Meeting';
      try {
        const res = await api.post('/integrations/zoom/meeting', { topic });
        const { join_url, meeting_id, password, topic: meetingTopic } = res.data.data as {
          join_url: string;
          meeting_id: string | number;
          password: string;
          topic: string;
        };
        const msg = `📹 **Zoom Meeting** — ${meetingTopic}\n🔗 ${join_url}\nMeeting ID: ${meeting_id} | Passcode: ${password}`;
        sendMessage(msg);
      } catch (err: unknown) {
        const axiosErr = err as { response?: { status?: number; data?: { notConnected?: boolean } } };
        if (axiosErr?.response?.status === 422 && axiosErr?.response?.data?.notConnected) {
          toast.error('Connect your Zoom account in Profile → Integrations first');
        } else {
          toast.error('Failed to create Zoom meeting');
        }
      }
      setContent('');
      return true;
    }
    case 'meet': {
      const topic = args || 'Meeting';
      try {
        const res = await api.post('/integrations/jitsi/meeting', { topic });
        const { url } = res.data.data as { url: string; room: string; topic: string | null };
        sendMessage(`🎥 **Video Call** — ${topic}\n👉 ${url}\n_No account needed — click to join instantly_`);
      } catch {
        toast.error('Failed to create meeting');
      }
      setContent('');
      return true;
    }
    case 'gmeet': {
      const topic = args || 'Meeting';
      try {
        const res = await api.post('/integrations/google-meet/meeting', { topic });
        const { meetingUri, meetingCode } = res.data.data as { meetingUri: string; meetingCode: string; name: string };
        sendMessage(`📹 **Google Meet** — ${topic}\n👉 ${meetingUri}\nMeeting code: ${meetingCode}`);
      } catch (err: unknown) {
        const axiosErr = err as { response?: { status?: number; data?: { notConnected?: boolean } } };
        if (axiosErr?.response?.status === 422 && axiosErr?.response?.data?.notConnected) {
          toast.error('Connect your Google account in Profile → Integrations');
        } else {
          toast.error('Failed to create Google Meet');
        }
      }
      setContent('');
      return true;
    }
    default:
      return false;
  }
}
