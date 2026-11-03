import { useState, useRef, useCallback } from 'react';
import { useTaskStore, Task } from '../../../stores/taskStore';
import { useProjectStore } from '../../../stores/projectStore';
import { format, addDays, differenceInDays, startOfDay } from 'date-fns';

interface Props {
  boardId: string;
  onTaskClick: (taskId: string) => void;
}

type Zoom = 'day' | 'week' | 'month';

const ZOOM_CONFIG: Record<Zoom, { cellWidth: number; labelFmt: string; headerFmt: string; cells: number }> = {
  day:   { cellWidth: 40,  labelFmt: 'd',    headerFmt: 'MMM yyyy', cells: 30  },
  week:  { cellWidth: 100, labelFmt: 'MMM d', headerFmt: 'yyyy',   cells: 26 },
  month: { cellWidth: 80,  labelFmt: 'MMM',   headerFmt: 'yyyy',   cells: 12  },
};

const ROW_H = 36;
const LEFT_W = 220;

export default function TimelineView({ boardId, onTaskClick }: Props) {
  const [zoom, setZoom] = useState<Zoom>('week');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return startOfDay(d);
  });
  const { tasksByBoard, updateTask } = useTaskStore();
  const { currentBoard } = useProjectStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<{ taskId: string; startX: number; origStart: Date; origEnd: Date } | null>(null);

  const tasks = (tasksByBoard[boardId] || []) as Task[];
  const visibleTasks = tasks.filter(t => t.start_date || t.due_date);

  const cfg = ZOOM_CONFIG[zoom];
  const cols = cfg.cells;

  const getDateCol = (date: Date): number =>
    differenceInDays(startOfDay(date), startDate);

  const getColDate = (col: number): Date =>
    addDays(startDate, col);

  const getCellsForZoom = (col: number): Date => {
    if (zoom === 'week') return addDays(startDate, col * 7);
    if (zoom === 'month') return addDays(startDate, col * 30);
    return addDays(startDate, col);
  };

  const getTaskBar = (task: Task) => {
    const start = task.start_date ? new Date(task.start_date) : (task.due_date ? new Date(task.due_date) : null);
    const end = task.due_date ? new Date(task.due_date) : (task.start_date ? new Date(task.start_date) : null);
    if (!start || !end) return null;

    let startCol = 0, endCol = 0;
    if (zoom === 'day') {
      startCol = getDateCol(start);
      endCol = getDateCol(end) + 1;
    } else if (zoom === 'week') {
      startCol = Math.floor(differenceInDays(start, startDate) / 7);
      endCol = Math.ceil(differenceInDays(end, startDate) / 7) + 1;
    } else {
      startCol = Math.floor(differenceInDays(start, startDate) / 30);
      endCol = Math.ceil(differenceInDays(end, startDate) / 30) + 1;
    }

    return { startCol, width: Math.max(1, endCol - startCol), start, end };
  };

  const handleBarMouseDown = useCallback((e: React.MouseEvent, task: Task, bar: ReturnType<typeof getTaskBar>) => {
    if (!bar) return;
    e.stopPropagation();
    draggingRef.current = {
      taskId: task.id,
      startX: e.clientX,
      origStart: bar.start,
      origEnd: bar.end,
    };

    const handleMouseMove = (mv: MouseEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const dx = mv.clientX - draggingRef.current.startX;
      const cellsShifted = Math.round(dx / cfg.cellWidth);
      const daysPerCell = zoom === 'day' ? 1 : zoom === 'week' ? 7 : 30;
      const daysShifted = cellsShifted * daysPerCell;

      const newStart = addDays(draggingRef.current.origStart, daysShifted);
      const newEnd = addDays(draggingRef.current.origEnd, daysShifted);

      // Visual only during drag (state update on mouseup)
      const el = containerRef.current.querySelector(`[data-task-bar="${task.id}"]`) as HTMLElement | null;
      if (el) {
        const newStartCol = zoom === 'day' ? getDateCol(newStart) : Math.floor(differenceInDays(newStart, startDate) / daysPerCell);
        el.style.left = `${newStartCol * cfg.cellWidth}px`;
      }
    };

    const handleMouseUp = async (mu: MouseEvent) => {
      if (!draggingRef.current) return;
      const dx = mu.clientX - draggingRef.current.startX;
      const cellsShifted = Math.round(dx / cfg.cellWidth);
      const daysPerCell = zoom === 'day' ? 1 : zoom === 'week' ? 7 : 30;
      const daysShifted = cellsShifted * daysPerCell;
      if (daysShifted !== 0) {
        const { origStart, origEnd, taskId } = draggingRef.current;
        const newStart = addDays(origStart, daysShifted);
        const newEnd = addDays(origEnd, daysShifted);
        await updateTask(taskId, {
          start_date: format(newStart, "yyyy-MM-dd'T'HH:mm:ssxxx"),
          due_date: format(newEnd, "yyyy-MM-dd'T'HH:mm:ssxxx"),
        } as Partial<Task>).catch(() => {});
      }
      draggingRef.current = null;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [zoom, cfg.cellWidth, startDate, updateTask]);

  const totalW = cols * cfg.cellWidth;
  const today = startOfDay(new Date());
  const todayCol = zoom === 'day'
    ? getDateCol(today)
    : zoom === 'week' ? Math.floor(differenceInDays(today, startDate) / 7)
    : Math.floor(differenceInDays(today, startDate) / 30);

  const statusMap = Object.fromEntries((currentBoard?.statuses || []).map(s => [s.id, s]));

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Controls */}
      <div className="flex items-center gap-3 px-6 py-2 border-b border-dark-700 flex-shrink-0">
        <div className="flex rounded-lg border border-dark-700 overflow-hidden">
          {(['day', 'week', 'month'] as Zoom[]).map(z => (
            <button
              key={z}
              onClick={() => setZoom(z)}
              className={`px-3 py-1 text-xs font-medium transition-colors ${
                zoom === z ? 'bg-pulse-600 text-white' : 'text-dark-400 hover:text-dark-200 hover:bg-dark-800'
              }`}
            >
              {z.charAt(0).toUpperCase() + z.slice(1)}
            </button>
          ))}
        </div>
        <button
          onClick={() => setStartDate(d => addDays(d, -(zoom === 'day' ? 7 : zoom === 'week' ? 4 * 7 : 3 * 30)))}
          className="p-1 text-dark-500 hover:text-dark-300"
        >‹</button>
        <button
          onClick={() => { const d = new Date(); d.setDate(d.getDate() - 7); setStartDate(startOfDay(d)); }}
          className="text-xs text-dark-500 hover:text-dark-300 px-2"
        >Today</button>
        <button
          onClick={() => setStartDate(d => addDays(d, (zoom === 'day' ? 7 : zoom === 'week' ? 4 * 7 : 3 * 30)))}
          className="p-1 text-dark-500 hover:text-dark-300"
        >›</button>
        <span className="text-xs text-dark-600 ml-2">
          {visibleTasks.length} tasks with dates
        </span>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Task name column */}
        <div className="flex-shrink-0 border-r border-dark-700 overflow-hidden" style={{ width: LEFT_W }}>
          {/* Header placeholder */}
          <div className="h-[52px] border-b border-dark-700 bg-dark-900" />
          {/* Task rows */}
          <div className="overflow-y-auto">
            {visibleTasks.map(task => {
              const status = statusMap[task.status_id || ''];
              return (
                <div
                  key={task.id}
                  onClick={() => onTaskClick(task.id)}
                  className="flex items-center gap-2 px-3 border-b border-dark-800 cursor-pointer hover:bg-dark-800/40 transition-colors"
                  style={{ height: ROW_H }}
                >
                  {status && (
                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: status.color }} />
                  )}
                  {task.is_milestone && <span className="text-amber-400 text-xs flex-shrink-0">◆</span>}
                  <span className="text-xs text-dark-300 truncate">{task.title}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Timeline grid */}
        <div className="flex-1 overflow-auto" ref={containerRef}>
          <div style={{ width: totalW, minWidth: '100%' }}>
            {/* Date header */}
            <div className="sticky top-0 z-10 bg-dark-900 border-b border-dark-700" style={{ height: 52 }}>
              <div className="flex" style={{ width: totalW }}>
                {Array.from({ length: cols }, (_, i) => {
                  const d = getCellsForZoom(i);
                  const isCurrentCell = todayCol === i;
                  return (
                    <div
                      key={i}
                      className={`flex-shrink-0 border-r border-dark-800 text-[10px] pt-2 text-center ${isCurrentCell ? 'text-pulse-400 bg-pulse-500/5' : 'text-dark-600'}`}
                      style={{ width: cfg.cellWidth }}
                    >
                      <div className="font-medium">{format(d, cfg.headerFmt)}</div>
                      <div>{format(d, cfg.labelFmt)}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Task bars */}
            {visibleTasks.map((task, rowIdx) => {
              const bar = getTaskBar(task);
              const status = statusMap[task.status_id || ''];
              const barColor = status?.color || '#6366f1';

              return (
                <div
                  key={task.id}
                  className="relative border-b border-dark-800"
                  style={{ width: totalW, height: ROW_H }}
                >
                  {/* Grid lines */}
                  {Array.from({ length: cols }, (_, i) => (
                    <div
                      key={i}
                      className={`absolute top-0 bottom-0 border-r ${i === todayCol ? 'border-pulse-500/30 bg-pulse-500/5' : 'border-dark-800'}`}
                      style={{ left: i * cfg.cellWidth, width: cfg.cellWidth }}
                    />
                  ))}

                  {/* Today line */}
                  {todayCol >= 0 && todayCol < cols && (
                    <div
                      className="absolute top-0 bottom-0 w-px bg-pulse-500/60 z-10 pointer-events-none"
                      style={{ left: todayCol * cfg.cellWidth + cfg.cellWidth / 2 }}
                    />
                  )}

                  {/* Task bar */}
                  {bar && (
                    <div
                      data-task-bar={task.id}
                      onMouseDown={e => handleBarMouseDown(e, task, bar)}
                      onClick={() => onTaskClick(task.id)}
                      className="absolute top-2 bottom-2 rounded cursor-grab active:cursor-grabbing flex items-center px-2 text-xs text-white font-medium truncate select-none hover:brightness-110 transition-all"
                      style={{
                        left: Math.max(0, bar.startCol) * cfg.cellWidth,
                        width: bar.width * cfg.cellWidth - 2,
                        backgroundColor: barColor,
                        opacity: 0.85,
                      }}
                    >
                      {task.is_milestone ? '◆' : task.title}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {visibleTasks.length === 0 && (
        <div className="flex-1 flex items-center justify-center text-dark-500 text-sm">
          No tasks with start or due dates to display on the timeline.
        </div>
      )}
    </div>
  );
}
