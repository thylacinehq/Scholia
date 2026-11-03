import { useState } from 'react';
import { useTaskStore, Task } from '../../../stores/taskStore';
import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, addMonths, subMonths, isSameMonth, isSameDay, isToday } from 'date-fns';

interface Props {
  boardId: string;
  onTaskClick: (taskId: string) => void;
}

export default function CalendarView({ boardId, onTaskClick }: Props) {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const { tasksByBoard, updateTask } = useTaskStore();

  const tasks = (tasksByBoard[boardId] || []) as Task[];

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const calStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  // Build grid of days
  const days: Date[] = [];
  let d = calStart;
  while (d <= calEnd) {
    days.push(new Date(d));
    d = addDays(d, 1);
  }

  const getTasksForDay = (day: Date): Task[] =>
    tasks.filter(t => t.due_date && isSameDay(new Date(t.due_date), day));

  const handleDrop = async (e: React.DragEvent, day: Date) => {
    e.preventDefault();
    if (!draggingTaskId) return;
    try {
      await updateTask(draggingTaskId, { due_date: format(day, 'yyyy-MM-dd') } as Partial<Task>);
    } catch { /* ignore */ }
    setDraggingTaskId(null);
  };

  const PRIORITY_COLORS: Record<string, string> = {
    urgent: 'bg-red-500/20 border-red-500/30 text-red-400',
    high: 'bg-orange-500/20 border-orange-500/30 text-orange-400',
    normal: 'bg-dark-700 border-dark-600 text-dark-300',
    low: 'bg-dark-800 border-dark-700 text-dark-500',
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Calendar header */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-dark-700 flex-shrink-0">
        <button
          onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
          className="p-1.5 text-dark-500 hover:text-dark-200 hover:bg-dark-800 rounded-lg transition-colors"
        >
          ‹
        </button>
        <h2 className="text-sm font-semibold text-dark-200">
          {format(currentMonth, 'MMMM yyyy')}
        </h2>
        <button
          onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
          className="p-1.5 text-dark-500 hover:text-dark-200 hover:bg-dark-800 rounded-lg transition-colors"
        >
          ›
        </button>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 border-b border-dark-700 flex-shrink-0">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
          <div key={day} className="px-3 py-2 text-[10px] font-semibold text-dark-600 uppercase text-center">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-7 h-full" style={{ minHeight: `${Math.ceil(days.length / 7) * 120}px` }}>
          {days.map((day, idx) => {
            const dayTasks = getTasksForDay(day);
            const inMonth = isSameMonth(day, currentMonth);
            const isT = isToday(day);

            return (
              <div
                key={idx}
                className={`border-b border-r border-dark-800 p-1 min-h-[120px] ${!inMonth ? 'bg-dark-950/50' : ''}`}
                onDragOver={e => e.preventDefault()}
                onDrop={e => handleDrop(e, day)}
              >
                <div className={`text-xs font-semibold mb-1 w-6 h-6 flex items-center justify-center rounded-full ${
                  isT ? 'bg-pulse-500 text-white' : inMonth ? 'text-dark-300' : 'text-dark-700'
                }`}>
                  {format(day, 'd')}
                </div>
                <div className="space-y-0.5">
                  {dayTasks.slice(0, 3).map(task => (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={() => setDraggingTaskId(task.id)}
                      onClick={() => onTaskClick(task.id)}
                      className={`text-[10px] px-1.5 py-0.5 rounded border truncate cursor-pointer hover:opacity-80 transition-opacity ${
                        PRIORITY_COLORS[task.priority] || PRIORITY_COLORS.normal
                      }`}
                    >
                      {task.is_milestone && <span className="mr-0.5">◆</span>}
                      {task.title}
                    </div>
                  ))}
                  {dayTasks.length > 3 && (
                    <div className="text-[9px] text-dark-600 px-1">+{dayTasks.length - 3} more</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
