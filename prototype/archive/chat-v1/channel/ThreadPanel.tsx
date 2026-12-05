import { useEffect, useRef } from 'react';
import { channelsById, questionsById, useApp } from '../../data/store';
import { Icon } from '../../ui/Icon';
import { Composer } from './Composer';
import { MessageRow } from './MessageRow';

/**
 * Thread (Slack's signature): slides in beside the channel instead of replacing it.
 * On small screens it covers the page as a full sheet.
 */
export function ThreadPanel({ parentId, onClose }: { parentId: string; onClose: () => void }) {
  const all = useApp((s) => s.messages);
  const send = useApp((s) => s.send);
  const parent = all.find((m) => m.id === parentId);
  const replies = all.filter((m) => m.parentId === parentId).sort((a, b) => a.at.localeCompare(b.at));
  const accepted = parent?.questionId ? questionsById.get(parent.questionId)?.acceptedMessageId : undefined;
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [replies.length]);

  if (!parent) return null;
  const channel = channelsById.get(parent.channelId)!;

  return (
    <aside
      aria-label="Thread"
      className="anim-slide fixed inset-0 z-30 flex flex-col bg-sheet lg:static lg:z-auto lg:w-[400px] lg:shrink-0 lg:border-l lg:border-rule lg:shadow-[-12px_0_32px_-20px_oklch(0.2_0.01_70/0.35)]"
    >
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-rule px-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">Thread</h2>
          <p className="truncate text-meta text-ink-3">
            {channel.kind === 'dm' ? channel.name : `#${channel.name}`}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close thread"
          className="grid h-9 w-9 place-items-center rounded-ctl text-ink-2 hover:bg-sunk"
        >
          <Icon name="close" size={18} />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto py-2">
        <MessageRow m={parent} />
        <div className="mx-5 my-2 flex items-center gap-3">
          <span className="font-mono text-[11px] text-ink-3">
            {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
          </span>
          <span className="h-px flex-1 bg-rule" />
        </div>
        {replies.map((r) => (
          <MessageRow key={r.id} m={r} kept={r.id === accepted} />
        ))}
        <div ref={endRef} />
      </div>

      <Composer placeholder="Reply in thread" onSend={(t) => send(parent.channelId, t, parent.id)} />
    </aside>
  );
}
