import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { channelsIn, useApp } from '../data/store';
import { workspaces, ME } from '../data/seed';
import { Icon, type IconName } from '../ui/Icon';
import { Avatar } from '../ui/Avatar';

/**
 * Workspace rail (Discord's signature): an edge bar on the left marks state.
 * Tall bar = active, short bar = unread, nothing = quiet.
 */
function EdgeBar({ state }: { state: 'active' | 'unread' | 'none' }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'absolute left-0 top-1/2 w-[3px] -translate-y-1/2 rounded-r-full bg-rail-ink transition-all duration-200',
        state === 'active' && 'h-7',
        state === 'unread' && 'h-2',
        state === 'none' && 'h-0',
      )}
    />
  );
}

function RailLink({ to, icon, label }: { to: string; icon: IconName; label: string }) {
  const { pathname } = useLocation();
  const active = pathname.startsWith(to);
  return (
    <NavLink
      to={to}
      title={label}
      aria-label={label}
      className="group relative flex w-full justify-center py-1"
      onClick={() => useApp.getState().setDrawer(false)}
    >
      <EdgeBar state={active ? 'active' : 'none'} />
      <span
        className={clsx(
          'grid h-10 w-10 place-items-center rounded-[10px] transition-colors',
          active ? 'bg-rail-2 text-rail-ink' : 'text-rail-dim group-hover:bg-rail-2 group-hover:text-rail-ink',
        )}
      >
        <Icon name={icon} size={20} />
      </span>
    </NavLink>
  );
}

export function Rail() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const unread = useApp((s) => s.unread);

  return (
    <nav aria-label="Workspaces" className="flex h-full w-[68px] shrink-0 flex-col items-center gap-1 bg-rail py-3">
      <RailLink to="/home" icon="home" label="Home" />
      <div className="my-1.5 h-px w-7 bg-rail-2" />

      {workspaces.map((ws) => {
        const active = pathname.startsWith(`/w/${ws.id}`);
        const hasUnread = channelsIn(ws.id).some((c) => c.id in unread);
        return (
          <button
            key={ws.id}
            title={ws.name}
            aria-label={ws.name}
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              useApp.getState().setWorkspace(ws.id);
              nav(`/w/${ws.id}`);
            }}
            className="group relative flex w-full justify-center py-1"
          >
            <EdgeBar state={active ? 'active' : hasUnread ? 'unread' : 'none'} />
            <span
              className={clsx(
                'grid h-[42px] w-[42px] place-items-center font-mono text-[12px] font-medium transition-all duration-200',
                active
                  ? 'rounded-[12px] bg-verdigris text-sheet'
                  : 'rounded-[14px] bg-rail-2 text-rail-ink group-hover:rounded-[12px] group-hover:bg-verdigris-ink',
              )}
            >
              {ws.short}
            </span>
          </button>
        );
      })}

      <div className="flex-1" />
      <RailLink to="/library" icon="library" label="Library" />
      <RailLink to="/ask" icon="ask" label="Ask" />
      <RailLink to="/explore" icon="explore" label="Explore" />
      <div className="mt-2">
        <Avatar id={ME} size={32} />
      </div>
    </nav>
  );
}
