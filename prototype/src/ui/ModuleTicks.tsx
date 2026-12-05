import clsx from 'clsx';
import type { ModuleState } from '../data/types';

/**
 * Readiness as one tick per module, not a percentage. Solid is filled, due is outlined in
 * verdigris, shaky is half filled, untouched is an empty hairline box.
 */
export const STATE_LABEL: Record<ModuleState, string> = {
  solid: 'Solid',
  due: 'Due for review',
  shaky: 'Shaky',
  untouched: 'Not started',
};

export function Tick({ state, size = 'md' }: { state: ModuleState; size?: 'sm' | 'md' }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'relative inline-block overflow-hidden rounded-[2px] border',
        size === 'sm' ? 'h-2.5 w-2.5' : 'h-3.5 w-6',
        state === 'solid' && 'border-verdigris bg-verdigris',
        state === 'due' && 'border-verdigris',
        state === 'shaky' && 'border-copper',
        state === 'untouched' && 'border-rule',
      )}
    >
      {state === 'shaky' && <span className="absolute inset-y-0 left-0 w-1/2 bg-copper" />}
    </span>
  );
}

export function ModuleTicks({ states, label }: { states: { code: string; state: ModuleState }[]; label: string }) {
  return (
    <span className="inline-flex items-center gap-1" role="img" aria-label={label}>
      {states.map((s) => (
        <Tick key={s.code} state={s.state} />
      ))}
    </span>
  );
}
