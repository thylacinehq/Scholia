import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import clsx from 'clsx';
import { channelsIn, institutionsById, useApp, workspacesById } from '../data/store';
import { messages as seedMessages } from '../data/seed';
import type { Channel, SourceKind } from '../data/types';
import { Icon } from '../ui/Icon';
import { Avatar } from '../ui/Avatar';
import { SOURCE, SourceTag } from '../ui/SourceTag';

function Group({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="mt-4">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="label-caps flex w-full items-center gap-1 px-3 py-1 text-ink-3 hover:text-ink-2"
      >
        <Icon name="down" size={13} className={clsx('transition-transform duration-150', !open && '-rotate-90')} />
        {title}
      </button>
      {open && <ul className="mt-0.5 space-y-px">{children}</ul>}
    </section>
  );
}

function ChannelRow({ c }: { c: Channel }) {
  const mentions = useApp((s) => s.unread[c.id]);
  const unread = mentions !== undefined;
  return (
    <li>
      <NavLink
        to={`/w/${c.workspaceId}/${c.id}`}
        onClick={() => useApp.getState().setDrawer(false)}
        className={({ isActive }) =>
          clsx(
            'mx-2 flex h-8 items-center gap-2 rounded-ctl px-2 text-[14px] transition-colors',
            isActive
              ? 'bg-verdigris-soft font-semibold text-verdigris-ink'
              : unread
                ? 'font-semibold text-ink hover:bg-paper'
                : 'text-ink-2 hover:bg-paper hover:text-ink',
          )
        }
      >
        {c.kind === 'dm' && c.peerId ? (
          <Avatar id={c.peerId} size={20} />
        ) : (
          <Icon name={c.visibility === 'private' ? 'lock' : 'hash'} size={15} className="shrink-0 opacity-70" />
        )}
        <span className="truncate">{c.name}</span>
        {mentions ? (
          <span className="ml-auto grid h-[18px] min-w-[18px] place-items-center rounded-[5px] bg-copper-ink px-1 font-mono text-[10.5px] text-sheet">
            {mentions}
          </span>
        ) : null}
      </NavLink>
    </li>
  );
}

const SOURCE_ORDER: Exclude<SourceKind, 'native'>[] = ['whatsapp', 'classroom', 'email', 'lms', 'telegram'];

export function Sidebar() {
  const wsId = useApp((s) => s.workspaceId);
  const ws = workspacesById.get(wsId)!;
  const inst = ws.institutionId ? institutionsById.get(ws.institutionId) : undefined;
  const all = channelsIn(ws.id);
  const rooms = all.filter((c) => c.kind !== 'dm');
  const dms = all.filter((c) => c.kind === 'dm');

  // How many items each source brought into this workspace.
  const ids = new Set(all.map((c) => c.id));
  const counts = SOURCE_ORDER.map((k) => ({
    k,
    n: seedMessages.filter((m) => ids.has(m.channelId) && m.source.kind === k).length,
  })).filter((x) => x.n > 0);

  return (
    <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-rule bg-sunk">
      <header className="border-b border-rule px-4 pb-3 pt-4">
        <h2 className="font-read text-[19px] font-medium leading-tight tracking-[-0.01em]">{ws.name}</h2>
        <p className="mt-0.5 text-meta text-ink-3">
          {inst ? `${inst.city} · KTU` : 'Open community · all KTU colleges'}
        </p>
      </header>

      <div className="flex-1 overflow-y-auto pb-6">
        <Group title="Channels">
          {rooms.map((c) => (
            <ChannelRow key={c.id} c={c} />
          ))}
        </Group>
        {dms.length > 0 && (
          <Group title="Direct messages">
            {dms.map((c) => (
              <ChannelRow key={c.id} c={c} />
            ))}
          </Group>
        )}
        {counts.length > 0 && (
          <Group title="Brought in from">
            {counts.map(({ k, n }) => (
              <li key={k}>
                <NavLink
                  to={`/home?source=${k}`}
                  onClick={() => useApp.getState().setDrawer(false)}
                  className="mx-2 flex h-8 items-center gap-2 rounded-ctl px-2 text-[14px] text-ink-2 hover:bg-paper hover:text-ink"
                >
                  <SourceTag kind={k} className="w-9 justify-center" />
                  <span className="truncate">{SOURCE[k].name}</span>
                  <span className="ml-auto font-mono text-[11px] text-ink-3">{n}</span>
                </NavLink>
              </li>
            ))}
          </Group>
        )}
      </div>
    </aside>
  );
}
