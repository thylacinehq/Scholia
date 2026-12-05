import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { institutionsById, peopleById, questionsById, resourcesById } from '../../data/store';
import { ME } from '../../data/seed';
import type { Message, QuestionStatus, Resource } from '../../data/types';
import { Avatar } from '../../ui/Avatar';
import { Icon } from '../../ui/Icon';
import { SourceLine, sourceColor } from '../../ui/SourceTag';
import { ago, clock } from '../../ui/time';

const ROLE_LABEL = { rep: 'Class rep', faculty: 'Faculty', mentor: 'Mentor', student: '' } as const;

const STATUS: Record<QuestionStatus, { label: string; cls: string }> = {
  open: { label: 'Open question', cls: 'border border-copper text-copper-ink' },
  answered: { label: 'Answered', cls: 'bg-verdigris-soft text-verdigris-ink' },
  resolved: { label: 'Kept', cls: 'bg-copper-soft text-copper-ink' },
};

export function StatusChip({ status }: { status: QuestionStatus }) {
  const s = STATUS[status];
  return (
    <span className={clsx('inline-flex h-5 items-center rounded-[5px] px-1.5 text-[11.5px] font-semibold', s.cls)}>
      {s.label}
    </span>
  );
}

const KIND_LABEL: Record<Resource['kind'], string> = {
  notes: 'Notes',
  'question-paper': 'Question paper',
  slides: 'Slides',
  notice: 'Notice',
  'lab-manual': 'Lab manual',
};

export function ResourceTile({ r }: { r: Resource }) {
  const inst = institutionsById.get(r.institutionId);
  return (
    <Link
      to={`/library?r=${r.id}`}
      className="group flex max-w-[440px] items-start gap-3 rounded-card border border-rule bg-sheet px-3 py-2.5 transition-colors hover:border-ink-3"
    >
      <span className="mt-0.5 grid h-8 w-7 shrink-0 place-items-center rounded-[4px] bg-sunk text-ink-2">
        <Icon name="file" size={16} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold text-ink group-hover:text-verdigris-ink">{r.title}</span>
        <span className="mt-0.5 block font-mono text-[11px] text-ink-3">
          {KIND_LABEL[r.kind]}
          {r.pages ? ` · ${r.pages} pp` : ''} · {inst?.short}
          {r.scope === 'global' ? ' · shared to all colleges' : ''}
        </span>
      </span>
    </Link>
  );
}

export interface ThreadInfo {
  count: number;
  lastAt: string;
  repliers: string[];
}

export function MessageRow({
  m,
  compact = false,
  thread,
  onOpenThread,
  kept = false,
  selected = false,
}: {
  m: Message;
  compact?: boolean;
  thread?: ThreadInfo;
  onOpenThread?: () => void;
  /** Render as kept knowledge (an accepted answer). */
  kept?: boolean;
  selected?: boolean;
}) {
  const author = peopleById.get(m.authorId)!;
  const q = m.questionId ? questionsById.get(m.questionId) : undefined;
  const imported = m.source.kind !== 'native';
  const foreign = author.institutionId !== peopleById.get(ME)!.institutionId;
  const role = ROLE_LABEL[author.role];

  return (
    <article
      className={clsx(
        'group relative flex gap-3 px-4 transition-colors sm:px-5',
        compact ? 'py-0.5' : 'pt-2.5 pb-1',
        selected ? 'bg-[oklch(0.955_0.015_178)]' : 'hover:bg-paper',
      )}
    >
      <div className="w-[34px] shrink-0">
        {compact ? (
          <time className="invisible block pt-1 text-right font-mono text-[10px] text-ink-3 group-hover:visible">
            {clock(m.at).replace(/ [AP]M$/, '')}
          </time>
        ) : (
          <Avatar id={m.authorId} />
        )}
      </div>

      <div className="min-w-0 flex-1">
        {!compact && (
          <header className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[14.5px] font-semibold text-ink">{author.name}</span>
            {role && <span className="text-[11.5px] font-semibold text-verdigris-ink">{role}</span>}
            {foreign && (
              <span className="font-mono text-[11px] text-ink-3">{institutionsById.get(author.institutionId)?.short}</span>
            )}
            <time className="font-mono text-[11px] text-ink-3" dateTime={m.at}>
              {clock(m.at)}
            </time>
            {q && <StatusChip status={q.status} />}
          </header>
        )}

        <div
          className={clsx(imported && 'mt-1 border-l-2 pl-3')}
          style={imported ? { borderColor: sourceColor(m.source.kind) } : undefined}
        >
          {imported && (
            <div className="mb-0.5">
              <SourceLine source={m.source} />
            </div>
          )}
          {kept && <p className="label-caps mt-1 text-copper-ink">Accepted answer · kept</p>}
          <p
            className={clsx(
              'whitespace-pre-wrap break-words',
              kept ? 'kept ml-3.5 mt-1' : 'text-[15px] leading-[1.55] text-ink',
            )}
          >
            {m.body}
          </p>
        </div>

        {m.resourceIds && m.resourceIds.length > 0 && (
          <div className="mt-2 flex flex-col gap-1.5">
            {m.resourceIds.map((id) => {
              const r = resourcesById.get(id);
              return r ? <ResourceTile key={id} r={r} /> : null;
            })}
          </div>
        )}

        {thread && thread.count > 0 && (
          <button
            onClick={onOpenThread}
            className="-ml-1.5 mt-1.5 flex items-center gap-2 rounded-ctl px-1.5 py-1 text-left hover:bg-sheet"
          >
            <span className="flex -space-x-1.5">
              {thread.repliers.slice(0, 3).map((id) => (
                <span key={id} className="rounded-full ring-2 ring-sheet">
                  <Avatar id={id} size={20} />
                </span>
              ))}
            </span>
            <span className="text-[13px] font-semibold text-verdigris-ink">
              {thread.count} {thread.count === 1 ? 'reply' : 'replies'}
            </span>
            <span className="text-meta text-ink-3">last {ago(thread.lastAt)}</span>
          </button>
        )}
      </div>
    </article>
  );
}
