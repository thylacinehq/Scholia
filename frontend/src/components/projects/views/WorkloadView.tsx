import { useState } from 'react';
import { useTaskStore, Task } from '../../../stores/taskStore';
import { useWorkspaceStore } from '../../../stores/workspaceStore';
import { format, startOfWeek, addDays, isSameDay } from 'date-fns';

interface Props {
  boardId: string;
  onTaskClick: (taskId: string) => void;
}

const HOURS_PER_DAY = 8;
const WEEKS = 3;

export default function WorkloadView({ boardId, onTaskClick }: Props) {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const { tasksByBoard } = useTaskStore();
  const { members } = useWorkspaceStore();

  const tasks = (tasksByBoard[boardId] || []) as Task[];

  // Build 21-day grid
  const days = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(weekStart, i));

  // For each member, find tasks due on each day
  const getMemberDayLoad = (memberId: string, day: Date) => {
    return tasks.filter(t => {
      if (!t.due_date) return false;
      if (!t.assignees?.some(a => a.user_id === memberId)) return false;
      return isSameDay(new Date(t.due_date), day);
    });
  };

  const getCapacityPct = (taskCount: number, estimateMinutes: number): number => {
    const hours = estimateMinutes / 60 || taskCount * 1; // 1h per task if no estimates
    return Math.min(100, Math.round((hours / HOURS_PER_DAY) * 100));
  };

  const totalMinutes = (dayTasks: Task[]) =>
    dayTasks.reduce((sum, t) => sum + (t.time_estimate_minutes || 60), 0);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header controls */}
      <div className="flex items-center gap-3 px-6 py-2 border-b border-dark-700 flex-shrink-0">
        <button
          onClick={() => setWeekStart(d => addDays(d, -7))}
          className="p-1 text-dark-500 hover:text-dark-300"
        >‹</button>
        <span className="text-sm text-dark-300">
          {format(weekStart, 'MMM d')} – {format(addDays(weekStart, WEEKS * 7 - 1), 'MMM d, yyyy')}
        </span>
        <button
          onClick={() => setWeekStart(d => addDays(d, 7))}
          className="p-1 text-dark-500 hover:text-dark-300"
        >›</button>
        <button
          onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
          className="text-xs text-dark-500 hover:text-dark-300 px-2"
        >This week</button>
        <span className="ml-auto text-xs text-dark-600">{HOURS_PER_DAY}h capacity/day</span>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full text-sm" style={{ minWidth: 900 }}>
          <thead>
            <tr className="border-b border-dark-700">
              <th className="text-left px-4 py-2 text-xs text-dark-500 font-medium sticky left-0 bg-dark-900 z-10" style={{ width: 160 }}>
                Member
              </th>
              {days.map((day, i) => {
                const isToday = isSameDay(day, new Date());
                return (
                  <th
                    key={i}
                    className={`text-center text-[10px] font-medium py-2 px-1 border-r border-dark-800 ${
                      isToday ? 'text-pulse-400 bg-pulse-500/5' : 'text-dark-600'
                    } ${day.getDay() === 0 || day.getDay() === 6 ? 'opacity-40' : ''}`}
                    style={{ width: 40, minWidth: 40 }}
                  >
                    <div>{format(day, 'EEE')[0]}</div>
                    <div>{format(day, 'd')}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {members.map(member => {
              const assignedTasks = tasks.filter(t => t.assignees?.some(a => a.user_id === member.id));
              if (assignedTasks.length === 0) return null;

              return (
                <tr key={member.id} className="border-b border-dark-800 hover:bg-dark-800/20">
                  <td className="px-4 py-2 sticky left-0 bg-dark-900 z-10">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-pulse-700 flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0">
                        {member.display_name?.[0]?.toUpperCase()}
                      </div>
                      <span className="text-xs text-dark-300 truncate max-w-[100px]">{member.display_name}</span>
                    </div>
                  </td>
                  {days.map((day, i) => {
                    const dayTasks = getMemberDayLoad(member.id, day);
                    const mins = totalMinutes(dayTasks);
                    const pct = getCapacityPct(dayTasks.length, mins);
                    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                    const isOver = pct > 100;
                    const isToday = isSameDay(day, new Date());

                    return (
                      <td
                        key={i}
                        className={`border-r border-dark-800 p-0.5 align-top ${
                          isWeekend ? 'bg-dark-950/30' : ''
                        } ${isToday ? 'bg-pulse-500/5' : ''}`}
                        style={{ width: 40, minWidth: 40 }}
                      >
                        {dayTasks.length > 0 && (
                          <div className="flex flex-col gap-0.5">
                            {/* Capacity bar */}
                            <div
                              className={`h-1 rounded-full ${isOver ? 'bg-red-500' : 'bg-emerald-500'}`}
                              style={{ width: `${Math.min(100, pct)}%`, opacity: 0.7 }}
                            />
                            {/* Task chips */}
                            {dayTasks.slice(0, 2).map(t => (
                              <div
                                key={t.id}
                                onClick={() => onTaskClick(t.id)}
                                className="text-[9px] px-1 py-0.5 rounded truncate cursor-pointer hover:opacity-80 transition-opacity"
                                style={{
                                  backgroundColor: isOver ? 'rgba(239,68,68,0.15)' : 'rgba(99,102,241,0.15)',
                                  color: isOver ? '#f87171' : '#818cf8',
                                  border: `1px solid ${isOver ? 'rgba(239,68,68,0.3)' : 'rgba(99,102,241,0.3)'}`,
                                }}
                                title={t.title}
                              >
                                {t.title.slice(0, 8)}
                              </div>
                            ))}
                            {dayTasks.length > 2 && (
                              <div className="text-[9px] text-dark-600 px-0.5">+{dayTasks.length - 2}</div>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>

        {members.filter(m => tasks.some(t => t.assignees?.some(a => a.user_id === m.id))).length === 0 && (
          <div className="flex items-center justify-center py-16 text-dark-500 text-sm">
            No assigned tasks in this period.
          </div>
        )}
      </div>
    </div>
  );
}
