import { Fragment, useEffect, useMemo, useRef } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { channelsById, channelsIn, nodePath, peopleById, useApp } from '../../data/store';
import type { Message } from '../../data/types';
import { MenuButton } from '../../shell/Shell';
import { Avatar } from '../../ui/Avatar';
import { Icon } from '../../ui/Icon';
import { dayKey, dayLabel } from '../../ui/time';
import { Composer } from './Composer';
import { MessageRow, type ThreadInfo } from './MessageRow';
import { ThreadPanel } from './ThreadPanel';

const DEFAULT_CHANNEL: Record<string, string> = { 'ws-pce': 'c-s5b', 'ws-commons': 'c-kc-cn' };

/** Messages from the same person, same source, within 6 minutes collapse into one group. */
function isContinuation(prev: Message | undefined, m: Message) {
  if (!prev) return false;
  return (
    prev.authorId === m.authorId &&
    prev.source.kind === m.source.kind &&
    dayKey(prev.at) === dayKey(m.at) &&
    new Date(m.at).getTime() - new Date(prev.at).getTime() < 6 * 60 * 1000 &&
    !m.questionId &&
    !prev.resourceIds?.length
  );
}

export function ChannelPage() {
  const { wsId = 'ws-pce', channelId } = useParams();
  const [params, setParams] = useSearchParams();
  const threadId = params.get('t');
  const all = useApp((s) => s.messages);
  const send = useApp((s) => s.send);
  const markRead = useApp((s) => s.markRead);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const endRef = useRef<HTMLDivElement>(null);

  const channel = channelId ? channelsById.get(channelId) : undefined;

  useEffect(() => {
    setWorkspace(wsId);
  }, [wsId, setWorkspace]);
  useEffect(() => {
    if (channelId) markRead(channelId);
  }, [channelId, markRead]);

  const { top, threads } = useMemo(() => {
    const inChannel = all.filter((m) => m.channelId === channelId).sort((a, b) => a.at.localeCompare(b.at));
    const threads = new Map<string, ThreadInfo>();
    for (const m of inChannel) {
      if (!m.parentId) continue;
      const t = threads.get(m.parentId) ?? { count: 0, lastAt: m.at, repliers: [] };
      t.count += 1;
      t.lastAt = m.at > t.lastAt ? m.at : t.lastAt;
      if (!t.repliers.includes(m.authorId)) t.repliers.push(m.authorId);
      threads.set(m.parentId, t);
    }
    return { top: inChannel.filter((m) => !m.parentId), threads };
  }, [all, channelId]);

  // Block body on purpose: scrollIntoView returns a Promise in current Chrome, and an
  // effect must not return anything but a cleanup function.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [channelId, top.length]);

  if (!channelId || !channel || channel.workspaceId !== wsId) {
    const fallback = DEFAULT_CHANNEL[wsId] ?? channelsIn(wsId)[0]?.id;
    return fallback ? <Navigate to={`/w/${wsId}/${fallback}`} replace /> : <Navigate to="/home" replace />;
  }

  const path = nodePath(channel.nodeId);
  const isDm = channel.kind === 'dm';
  const peer = channel.peerId ? peopleById.get(channel.peerId) : undefined;
  const openThread = (id: string) => setParams({ t: id });
  const closeThread = () => setParams({});

  return (
    <div className="flex h-full">
      <section className="flex min-w-0 flex-1 flex-col bg-sheet">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-rule px-3 sm:px-5">
          <MenuButton />
          {isDm && channel.peerId ? (
            <Avatar id={channel.peerId} size={26} />
          ) : (
            <Icon name={channel.visibility === 'private' ? 'lock' : 'hash'} size={18} className="text-ink-3" />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15.5px] font-semibold leading-tight">{channel.name}</h1>
            <p className="truncate text-meta text-ink-3">
              {isDm ? peer?.cohort ?? peer?.role : channel.topic}
            </p>
          </div>
          {path.length > 0 && (
            <nav aria-label="Syllabus position" className="hidden items-center gap-1 font-mono text-[11px] text-ink-3 xl:flex">
              {path.map((n, i) => (
                <Fragment key={n.id}>
                  {i > 0 && <span aria-hidden="true">/</span>}
                  <span title={n.name} className={i === path.length - 1 ? 'text-ink-2' : undefined}>
                    {n.code ?? n.name}
                  </span>
                </Fragment>
              ))}
            </nav>
          )}
          {channel.visibility === 'private' && !isDm && (
            <span className="hidden rounded-[5px] border border-rule px-1.5 py-0.5 text-[11px] font-semibold text-ink-2 sm:inline">
              Private, never shared
            </span>
          )}
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-3" key={channelId}>
          {/* Spacer: short channels sit at the bottom, next to the composer, like any chat. */}
          <div className="flex-1" aria-hidden="true" />
          <div className="px-5 pb-2 pt-8 sm:px-6">
            <p className="label-caps text-ink-3">{isDm ? 'Direct message' : 'Start of channel'}</p>
            <h2 className="title-read mt-1">{isDm ? peer?.name : `#${channel.name}`}</h2>
            {channel.topic && <p className="mt-1 max-w-read text-ink-2">{channel.topic}</p>}
          </div>

          {top.map((m, i) => {
            const prev = top[i - 1];
            const newDay = !prev || dayKey(prev.at) !== dayKey(m.at);
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <div className="sticky top-0 z-10 flex items-center gap-3 bg-sheet px-5 py-1.5 sm:px-6">
                    <span className="h-px flex-1 bg-rule" />
                    <span className="font-mono text-[11px] text-ink-3">{dayLabel(m.at)}</span>
                    <span className="h-px flex-1 bg-rule" />
                  </div>
                )}
                <div className="anim-appear">
                  <MessageRow
                    m={m}
                    compact={!newDay && isContinuation(prev, m)}
                    thread={threads.get(m.id)}
                    onOpenThread={() => openThread(m.id)}
                    selected={threadId === m.id}
                  />
                </div>
              </Fragment>
            );
          })}
          <div ref={endRef} />
        </div>

        <Composer
          key={`composer-${channelId}`}
          placeholder={isDm ? `Message ${channel.name}` : `Message #${channel.name}`}
          onSend={(t) => send(channel.id, t)}
        />
      </section>

      {threadId && <ThreadPanel key={threadId} parentId={threadId} onClose={closeThread} />}
    </div>
  );
}
