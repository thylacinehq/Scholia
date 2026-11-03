import { useMemo, useState } from 'react';
import { useTaskStore } from '../../../stores/taskStore';
import { useProjectStore } from '../../../stores/projectStore';

interface Props {
  boardId: string;
}

type ChartType = 'status' | 'priority' | 'assignee' | 'group' | 'completion_trend';

const PRIORITY_COLORS: Record<string, string> = {
  urgent: '#ef4444',
  high: '#f97316',
  medium: '#eab308',
  low: '#6b7280',
  none: '#374151',
};

const PRIORITY_LABELS: Record<string, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  none: 'No Priority',
};

export default function ChartView({ boardId }: Props) {
  const tasks = useTaskStore(s => s.tasksByBoard[boardId] || []);
  const currentBoard = useProjectStore(s => s.currentBoard);
  const [chartType, setChartType] = useState<ChartType>('status');

  const activeTasks = useMemo(() => tasks.filter(t => !t.archived_at), [tasks]);

  // ── Status distribution ──────────────────────────────────────────────
  const statusData = useMemo(() => {
    const counts: Record<string, { name: string; color: string; count: number }> = {};
    for (const task of activeTasks) {
      const key = task.status_id || 'none';
      if (!counts[key]) {
        counts[key] = {
          name: task.status_name || 'No Status',
          color: task.status_color || '#6b7280',
          count: 0,
        };
      }
      counts[key].count++;
    }
    return Object.values(counts).sort((a, b) => b.count - a.count);
  }, [activeTasks]);

  // ── Priority distribution ────────────────────────────────────────────
  const priorityData = useMemo(() => {
    const counts: Record<string, number> = { urgent: 0, high: 0, medium: 0, low: 0, none: 0 };
    for (const task of activeTasks) {
      const p = task.priority || 'none';
      counts[p] = (counts[p] || 0) + 1;
    }
    return Object.entries(counts)
      .map(([priority, count]) => ({ priority, count, color: PRIORITY_COLORS[priority] || '#6b7280', label: PRIORITY_LABELS[priority] || priority }))
      .filter(d => d.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [activeTasks]);

  // ── Assignee distribution ────────────────────────────────────────────
  const assigneeData = useMemo(() => {
    const counts: Record<string, { name: string; count: number }> = {};
    let unassigned = 0;
    for (const task of activeTasks) {
      if (!task.assignees || task.assignees.length === 0) {
        unassigned++;
      } else {
        for (const a of task.assignees) {
          if (!counts[a.user_id]) counts[a.user_id] = { name: a.display_name, count: 0 };
          counts[a.user_id].count++;
        }
      }
    }
    const result = Object.values(counts).sort((a, b) => b.count - a.count);
    if (unassigned > 0) result.push({ name: 'Unassigned', count: unassigned });
    return result;
  }, [activeTasks]);

  // ── Group distribution ───────────────────────────────────────────────
  const groupData = useMemo(() => {
    const counts: Record<string, { name: string; color?: string; count: number }> = {};
    for (const task of activeTasks) {
      const key = task.group_id || 'none';
      if (!counts[key]) {
        const group = currentBoard?.groups.find(g => g.id === key);
        counts[key] = { name: task.group_name || group?.name || 'No Group', color: group?.color || undefined, count: 0 };
      }
      counts[key].count++;
    }
    return Object.values(counts).sort((a, b) => b.count - a.count);
  }, [activeTasks, currentBoard]);

  // ── Completion trend (last 14 days) ──────────────────────────────────
  const completionTrend = useMemo(() => {
    const days: { label: string; date: string; count: number }[] = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const label = i === 0 ? 'Today' : i === 1 ? 'Yesterday' : `${d.getMonth() + 1}/${d.getDate()}`;
      days.push({ label, date: dateStr, count: 0 });
    }
    for (const task of tasks) {
      if (task.completed_at) {
        const d = task.completed_at.slice(0, 10);
        const bucket = days.find(b => b.date === d);
        if (bucket) bucket.count++;
      }
    }
    return days;
  }, [tasks]);

  // ── Helpers ──────────────────────────────────────────────────────────
  const renderBars = (data: { name: string; color?: string; count: number }[], accentFn?: (item: { name: string; color?: string; count: number }) => string) => {
    const max = Math.max(...data.map(d => d.count), 1);
    return (
      <div className="space-y-3">
        {data.map((item, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="w-28 text-xs text-dark-400 truncate text-right flex-shrink-0">{item.name}</div>
            <div className="flex-1 bg-dark-800 rounded-full h-5 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 flex items-center px-2"
                style={{
                  width: `${Math.max((item.count / max) * 100, 4)}%`,
                  backgroundColor: accentFn ? accentFn(item) : (item.color || '#6366f1'),
                }}
              >
                <span className="text-xs text-white font-medium ml-auto">{item.count}</span>
              </div>
            </div>
            <div className="w-8 text-xs text-dark-500 text-right flex-shrink-0">{activeTasks.length > 0 ? Math.round((item.count / activeTasks.length) * 100) : 0}%</div>
          </div>
        ))}
      </div>
    );
  };

  const renderSparkline = () => {
    const max = Math.max(...completionTrend.map(d => d.count), 1);
    const w = 600;
    const h = 120;
    const padX = 0;
    const padY = 10;
    const pts = completionTrend.map((d, i) => {
      const x = padX + (i / (completionTrend.length - 1)) * (w - padX * 2);
      const y = padY + (1 - d.count / max) * (h - padY * 2);
      return `${x},${y}`;
    });
    const area = [
      ...completionTrend.map((d, i) => {
        const x = padX + (i / (completionTrend.length - 1)) * (w - padX * 2);
        const y = padY + (1 - d.count / max) * (h - padY * 2);
        return `${x},${y}`;
      }),
      `${w - padX},${h - padY}`,
      `${padX},${h - padY}`,
    ];

    return (
      <div>
        <div className="overflow-x-auto">
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ minWidth: 320, height: 120 }}>
            <defs>
              <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon points={area.join(' ')} fill="url(#areaGrad)" />
            <polyline points={pts.join(' ')} fill="none" stroke="#6366f1" strokeWidth="2" strokeLinejoin="round" />
            {completionTrend.map((d, i) => {
              const x = padX + (i / (completionTrend.length - 1)) * (w - padX * 2);
              const y = padY + (1 - d.count / max) * (h - padY * 2);
              return <circle key={i} cx={x} cy={y} r={3} fill="#6366f1" />;
            })}
          </svg>
        </div>
        <div className="flex justify-between mt-1 px-1">
          {completionTrend.filter((_, i) => i % 2 === 0).map((d, i) => (
            <span key={i} className="text-xs text-dark-600">{d.label}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-2 mt-4">
          {completionTrend.slice(-7).map((d, i) => (
            <div key={i} className="text-center">
              <div className="text-lg font-semibold text-dark-200">{d.count}</div>
              <div className="text-xs text-dark-600">{d.label}</div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const chartTabs: { key: ChartType; label: string; icon: string }[] = [
    { key: 'status', label: 'By Status', icon: '🟢' },
    { key: 'priority', label: 'By Priority', icon: '🔴' },
    { key: 'assignee', label: 'By Assignee', icon: '👤' },
    { key: 'group', label: 'By Group', icon: '📁' },
    { key: 'completion_trend', label: 'Completion Trend', icon: '📈' },
  ];

  return (
    <div className="flex flex-col h-full overflow-auto bg-dark-950 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-base font-semibold text-dark-100">Charts</h2>
          <p className="text-xs text-dark-500 mt-0.5">{activeTasks.length} active tasks</p>
        </div>
        <div className="flex items-center gap-1 bg-dark-900 border border-dark-700 rounded-lg p-1">
          {chartTabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setChartType(tab.key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                chartType === tab.key
                  ? 'bg-dark-700 text-dark-100'
                  : 'text-dark-400 hover:text-dark-200 hover:bg-dark-800'
              }`}
            >
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Chart panel */}
      <div className="bg-dark-900 border border-dark-700 rounded-xl p-6 max-w-2xl">
        {activeTasks.length === 0 ? (
          <div className="text-center py-12 text-dark-500">
            <p className="text-3xl mb-3">📊</p>
            <p className="text-sm">No tasks yet — charts will appear once tasks are added.</p>
          </div>
        ) : (
          <>
            {chartType === 'status' && (
              <>
                <h3 className="text-sm font-medium text-dark-200 mb-4">Tasks by Status</h3>
                {statusData.length === 0
                  ? <p className="text-sm text-dark-500">No status data.</p>
                  : renderBars(statusData)}
              </>
            )}
            {chartType === 'priority' && (
              <>
                <h3 className="text-sm font-medium text-dark-200 mb-4">Tasks by Priority</h3>
                {renderBars(priorityData.map(d => ({ name: d.label, color: d.color, count: d.count })))}
              </>
            )}
            {chartType === 'assignee' && (
              <>
                <h3 className="text-sm font-medium text-dark-200 mb-4">Tasks by Assignee</h3>
                {assigneeData.length === 0
                  ? <p className="text-sm text-dark-500">No assignees.</p>
                  : renderBars(assigneeData.map(d => ({ name: d.name, count: d.count })))}
              </>
            )}
            {chartType === 'group' && (
              <>
                <h3 className="text-sm font-medium text-dark-200 mb-4">Tasks by Group</h3>
                {groupData.length === 0
                  ? <p className="text-sm text-dark-500">No groups.</p>
                  : renderBars(groupData)}
              </>
            )}
            {chartType === 'completion_trend' && (
              <>
                <h3 className="text-sm font-medium text-dark-200 mb-4">Completion Trend — Last 14 Days</h3>
                {renderSparkline()}
              </>
            )}
          </>
        )}
      </div>

      {/* Summary cards */}
      {activeTasks.length > 0 && chartType !== 'completion_trend' && (
        <div className="grid grid-cols-4 gap-3 mt-6 max-w-2xl">
          {[
            { label: 'Total Tasks', value: activeTasks.length, color: 'text-dark-200' },
            { label: 'Completed', value: activeTasks.filter(t => t.status_category === 'done' || t.status_category === 'closed').length, color: 'text-green-400' },
            { label: 'In Progress', value: activeTasks.filter(t => t.status_category === 'active').length, color: 'text-blue-400' },
            { label: 'Not Started', value: activeTasks.filter(t => t.status_category === 'not_started').length, color: 'text-dark-400' },
          ].map(card => (
            <div key={card.label} className="bg-dark-900 border border-dark-700 rounded-lg p-3 text-center">
              <div className={`text-2xl font-bold ${card.color}`}>{card.value}</div>
              <div className="text-xs text-dark-500 mt-0.5">{card.label}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
