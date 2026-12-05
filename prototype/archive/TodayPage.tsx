import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { format } from 'date-fns';
import { deadlines, messages } from '../../data/seed';
import { examPortion } from '../../data/seed-student';
import {
  canMiss,
  daysUntil,
  markFor,
  messagesById,
  modulesOf,
  nextExam,
  nodesById,
  pencilNote,
  readiness,
  subjects,
  useApp,
} from '../../data/store';
import { PencilNote } from '../../ui/PencilNote';
import { ModuleTicks, STATE_LABEL } from '../../ui/ModuleTicks';
import { SourceTag } from '../../ui/SourceTag';
import { Icon } from '../../ui/Icon';

/**
 * Today: the student's home. Ordered by the exam clock.
 *  1. the guide's one line (the Pencil Note)
 *  2. exam readiness, one row per subject, one tick per module in the portion
 *  3. what is due, one action per row
 *  4. a door into the classroom for everything new
 */
export function TodayPage() {
  const navigate = useNavigate();
  const progress = useApp((s) => s.progress);
  const notes = useApp((s) => s.notes);
  const notToday = useApp((s) => s.notToday);
  const tone = useApp((s) => s.tone);
  const pressNotToday = useApp((s) => s.pressNotToday);
  const note = pencilNote({ progress, notes, notToday, tone });
  const exam = nextExam();
  const days = exam ? daysUntil(exam.starts) : 99;
  const examMode = days <= 14;

  return (
    <div className="mx-auto w-full max-w-[46rem] px-5 pb-16 pt-6 lg:px-8 lg:pt-12">
      <header className="flex items-baseline justify-between gap-4">
        <h1 className="text-[13px] font-semibold text-ink-2">{format(new Date(), 'EEEE d MMMM')}</h1>
        <Link to="/classroom" className="font-mono text-[11.5px] text-ink-3 hover:text-verdigris-ink">
          PCE · S5 CSE B
        </Link>
      </header>

      <div className="mt-6 lg:mt-8">
        <PencilNote
          note={note}
          onStart={note.nodeId ? () => navigate(`/practice/${note.nodeId}`) : undefined}
          onNotToday={pressNotToday}
        />
      </div>

      {examMode && exam && <ExamBlock name={exam.name} starts={exam.starts} />}
      <DueBlock />
      <ClassDoor />
      {!examMode && exam && <ExamBlock name={exam.name} starts={exam.starts} />}
    </div>
  );

  function ExamBlock({ name, starts }: { name: string; starts: string }) {
    return (
      <section aria-labelledby="exam-h" className="mt-12">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-ink pb-2">
          <h2 id="exam-h" className="label-caps whitespace-nowrap text-ink">
            {name}
          </h2>
          <span className="font-mono text-[11.5px] text-ink-2">
            {days <= 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`} · from {format(new Date(starts), 'EEE d MMM')} · Modules 1 to 3
          </span>
        </div>
        <ul>
          {subjects().map((subj) => {
            const r = readiness(subj.id, progress);
            const mods = modulesOf(subj.id).filter((m) => examPortion.series2.includes(m.id));
            const weak = r.weakest ? nodesById.get(r.weakest) : undefined;
            const weakState = r.weakest ? progress[r.weakest]?.state ?? 'untouched' : undefined;
            const mark = markFor(subj.id);
            return (
              <li key={subj.id} className="border-b border-rule">
                <Link
                  to={`/classroom/${subj.id}${weak ? `#${weak.id}` : ''}`}
                  className="group grid grid-cols-[3.25rem_1fr_auto] items-center gap-x-3 gap-y-1 py-3.5 sm:grid-cols-[3.25rem_minmax(0,1fr)_auto_auto]"
                >
                  <span className="font-mono text-[13px] font-medium text-ink">{subj.code}</span>
                  <span className="min-w-0">
                    <span className="block text-[14.5px] font-semibold leading-snug group-hover:text-verdigris-ink">{subj.name}</span>
                    <span className="block text-[12.5px] text-ink-2">
                      {weak ? (
                        <>
                          Module {weak.code?.replace('M', '')} {STATE_LABEL[weakState!].toLowerCase()}
                        </>
                      ) : (
                        'Portion solid'
                      )}
                      {mark && <span className="text-ink-3"> · Series 1: {mark.got}/{mark.max}</span>}
                    </span>
                  </span>
                  <ModuleTicks
                    label={`${subj.code} readiness: ${mods.map((m) => `${m.code} ${STATE_LABEL[progress[m.id]?.state ?? 'untouched']}`).join(', ')}`}
                    states={mods.map((m) => ({ code: m.code!, state: progress[m.id]?.state ?? 'untouched' }))}
                  />
                  <Icon name="chevron" size={16} className="hidden text-ink-3 group-hover:text-ink sm:block" />
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-ink-3">
          <Legend state="solid" /> <Legend state="due" /> <Legend state="shaky" /> <Legend state="untouched" />
        </p>
      </section>
    );
  }
}

function Legend({ state }: { state: 'solid' | 'due' | 'shaky' | 'untouched' }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <ModuleTicks label="" states={[{ code: state, state }]} />
      {STATE_LABEL[state]}
    </span>
  );
}

/** What is due: one verb per row. Attendance shows only when it is close to the 75% line. */
function DueBlock() {
  const done = useApp((s) => s.done);
  const toggleDone = useApp((s) => s.toggleDone);
  const upcoming = deadlines
    .filter((d) => daysUntil(d.due) >= 0 && d.id !== 'd4') // the exam itself sits in the exam block
    .sort((a, b) => a.due.localeCompare(b.due));
  const risky = subjects()
    .map((s) => ({ s, ...canMiss(s.id) }))
    .filter((x) => x.more <= 2);

  return (
    <section aria-labelledby="due-h" className="mt-12">
      <div className="flex items-baseline gap-3 border-b border-ink pb-2">
        <h2 id="due-h" className="label-caps text-ink">
          Due
        </h2>
        <span className="font-mono text-[11.5px] text-ink-2">
          {upcoming.filter((d) => !done[d.id]).length} open
        </span>
      </div>
      <ul>
        {upcoming.map((d) => {
          const left = daysUntil(d.due);
          const src = messagesById.get(d.sourceMessageId)?.source;
          const isDone = !!done[d.id];
          return (
            <li key={d.id} className="flex items-center gap-3 border-b border-rule py-3">
              <div className="min-w-0 flex-1">
                <p className={clsx('text-[14.5px] font-medium leading-snug', isDone && 'text-ink-3 line-through')}>{d.title}</p>
                <p className="mt-0.5 flex items-center gap-2 font-mono text-[11.5px] text-ink-3">
                  <span className={clsx(left <= 2 && !isDone && 'font-medium text-copper-ink')}>
                    {left === 0 ? 'Today' : left === 1 ? 'Tomorrow' : format(new Date(d.due), 'EEE d MMM')}, {format(new Date(d.due), 'h:mm a')}
                  </span>
                  {src && src.kind !== 'native' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <SourceTag kind={src.kind} />
                    </>
                  )}
                </p>
              </div>
              <button
                onClick={() => toggleDone(d.id)}
                aria-pressed={isDone}
                className={clsx(
                  'flex h-9 shrink-0 items-center gap-1.5 rounded-ctl border px-3 text-[13px] font-semibold transition-colors',
                  isDone ? 'border-verdigris bg-verdigris-soft text-verdigris-ink' : 'border-rule text-ink-2 hover:border-ink-3 hover:text-ink',
                )}
              >
                {isDone && <Icon name="check" size={15} strokeWidth={2.2} />}
                {isDone ? 'Done' : 'Mark done'}
              </button>
            </li>
          );
        })}
        {risky.map(({ s, pct, more }) => (
          <li key={s.id} className="flex items-center gap-3 border-b border-rule py-3">
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-medium leading-snug">
                {s.code} attendance {pct.toFixed(1)}%
              </p>
              <p className="mt-0.5 font-mono text-[11.5px] font-medium text-copper-ink">
                {more === 0 ? "Can't miss a single class before Series 2" : `Can miss ${more} more, then you drop under 75%`}
              </p>
            </div>
            <span className="font-mono text-[11.5px] text-ink-3">KTU needs 75%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ClassDoor() {
  const recent = messages.filter(
    (m) => (m.channelId === 'c-ann' || m.channelId === 'c-s5b') && Date.now() - new Date(m.at).getTime() < 2 * 864e5,
  );
  return (
    <Link
      to="/classroom"
      className="group mt-8 flex items-center gap-3 rounded-card border border-rule bg-sheet px-4 py-3.5 hover:border-ink-3"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-semibold group-hover:text-verdigris-ink">
          New in your classroom <span className="font-mono text-[12px] font-medium text-ink-3">({recent.length})</span>
        </span>
        <span className="block truncate text-[12.5px] text-ink-2">{recent[recent.length - 1]?.body}</span>
      </span>
      <Icon name="arrow" size={17} className="text-ink-3 group-hover:text-ink" />
    </Link>
  );
}
