import type { SourceKind, SourceRef } from '../data/types';

/** Quiet letter tags, never brand marks. Colours live in styles/index.css (--src-*). */
export const SOURCE: Record<Exclude<SourceKind, 'native'>, { tag: string; name: string; v: string }> = {
  whatsapp: { tag: 'WA', name: 'WhatsApp', v: 'wa' },
  classroom: { tag: 'GC', name: 'Classroom', v: 'gc' },
  email: { tag: 'EM', name: 'Email', v: 'em' },
  lms: { tag: 'LMS', name: 'College portal', v: 'lms' },
  telegram: { tag: 'TG', name: 'Telegram', v: 'tg' },
};

export function sourceColor(kind: SourceKind) {
  return kind === 'native' ? undefined : `var(--src-${SOURCE[kind].v})`;
}

export function SourceTag({ kind, className = '' }: { kind: SourceKind; className?: string }) {
  if (kind === 'native') return null;
  const s = SOURCE[kind];
  return (
    <span
      className={`inline-flex h-5 items-center rounded-[5px] px-1.5 font-mono text-[11px] font-medium tracking-wide ${className}`}
      style={{ color: `var(--src-${s.v})`, background: `var(--src-${s.v}-bg)` }}
      title={s.name}
    >
      {s.tag}
    </span>
  );
}

/** "via WhatsApp, S5 CSE B (official), from Prof. Meera Krishnan" */
export function SourceLine({ source }: { source: SourceRef }) {
  if (source.kind === 'native') return null;
  const s = SOURCE[source.kind];
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 text-meta text-ink-3">
      <SourceTag kind={source.kind} />
      <span>
        via {s.name}
        {source.label && <>, {source.label}</>}
        {source.originalSender && <>, from {source.originalSender}</>}
      </span>
    </span>
  );
}
