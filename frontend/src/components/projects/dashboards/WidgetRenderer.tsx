import { Widget } from '../../../stores/dashboardStore';

function SkeletonBar() {
  return <div className="h-4 bg-dark-700 rounded animate-pulse w-full" />;
}

function CSSBar({ label, value, max, color }: { label: string; value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-24 text-dark-400 truncate">{label}</span>
      <div className="flex-1 bg-dark-700 rounded-full h-2 overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: color || '#8b5cf6' }} />
      </div>
      <span className="w-8 text-right text-dark-300">{value}</span>
    </div>
  );
}

// SVG sparkline
function Sparkline({ points, color = '#8b5cf6', height = 60 }: { points: number[]; color?: string; height?: number }) {
  if (!points.length) return <div className="text-xs text-dark-600">No data</div>;
  const max = Math.max(...points, 1);
  const w = 200;
  const h = height;
  const pts = points.map((v, i) => {
    const x = (i / (points.length - 1)) * w;
    const y = h - (v / max) * h;
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" />
    </svg>
  );
}

function TaskCounterWidget({ widget, data }: { widget: Widget; data: unknown }) {
  const d = data as { count?: number } | null;
  return (
    <div className="flex flex-col items-center justify-center h-full">
      {d == null ? <SkeletonBar /> : (
        <>
          <div className="text-4xl font-bold text-white">{d.count ?? 0}</div>
          <div className="text-sm text-dark-400 mt-1">{widget.title}</div>
        </>
      )}
    </div>
  );
}

function StatusChartWidget({ data }: { data: unknown }) {
  const rows = data as Array<{ name: string; color: string; count: number }> | null;
  if (!rows) return <div className="space-y-2">{[0,1,2].map(i => <SkeletonBar key={i} />)}</div>;
  const max = Math.max(...rows.map(r => r.count), 1);
  return (
    <div className="space-y-2">
      {rows.map(r => <CSSBar key={r.name} label={r.name} value={r.count} max={max} color={r.color} />)}
      {rows.length === 0 && <p className="text-xs text-dark-600">No data</p>}
    </div>
  );
}

function AssigneeChartWidget({ data }: { data: unknown }) {
  const rows = data as Array<{ display_name: string; count: number }> | null;
  if (!rows) return <div className="space-y-2">{[0,1,2].map(i => <SkeletonBar key={i} />)}</div>;
  const max = Math.max(...rows.map(r => r.count), 1);
  return (
    <div className="space-y-2">
      {rows.map(r => <CSSBar key={r.display_name} label={r.display_name} value={r.count} max={max} />)}
      {rows.length === 0 && <p className="text-xs text-dark-600">No data</p>}
    </div>
  );
}

function PriorityChartWidget({ data }: { data: unknown }) {
  const COLORS: Record<string, string> = { urgent: '#ef4444', high: '#f97316', normal: '#3b82f6', low: '#6b7280' };
  const rows = data as Array<{ priority: string; count: number }> | null;
  if (!rows) return <div className="space-y-2">{[0,1,2].map(i => <SkeletonBar key={i} />)}</div>;
  const max = Math.max(...rows.map(r => r.count), 1);
  return (
    <div className="space-y-2">
      {rows.map(r => <CSSBar key={r.priority} label={r.priority} value={r.count} max={max} color={COLORS[r.priority]} />)}
    </div>
  );
}

function BurndownWidget({ data }: { data: unknown }) {
  const d = data as { totalTasks: number; dailyCompleted: Array<{ day: string; completed: number }> } | null;
  if (!d) return <SkeletonBar />;
  let remaining = d.totalTasks;
  const points = d.dailyCompleted.map(r => { remaining -= r.completed; return remaining; });
  return <Sparkline points={[d.totalTasks, ...points]} color="#8b5cf6" />;
}

function VelocityWidget({ data }: { data: unknown }) {
  const rows = data as Array<{ name: string; completed_points: number }> | null;
  if (!rows) return <div className="space-y-2">{[0,1,2].map(i => <SkeletonBar key={i} />)}</div>;
  const max = Math.max(...rows.map(r => Number(r.completed_points)), 1);
  return (
    <div className="space-y-2">
      {rows.map(r => <CSSBar key={r.name} label={r.name} value={Number(r.completed_points)} max={max} color="#06b6d4" />)}
    </div>
  );
}

function TimeLoggedWidget({ data }: { data: unknown }) {
  const rows = data as Array<{ day: string; total_seconds: number }> | null;
  if (!rows) return <SkeletonBar />;
  const points = rows.map(r => Math.round(r.total_seconds / 3600));
  return (
    <div className="space-y-1">
      <Sparkline points={points.length ? points : [0]} color="#10b981" height={50} />
      <p className="text-xs text-dark-500">Hours logged per day</p>
    </div>
  );
}

function OverdueListWidget({ data }: { data: unknown }) {
  const rows = data as Array<{ id: string; title: string; due_date: string; priority: string; assignees: Array<{ display_name: string }> }> | null;
  if (!rows) return <div className="space-y-2">{[0,1,2].map(i => <SkeletonBar key={i} />)}</div>;
  return (
    <div className="space-y-1 overflow-y-auto max-h-40">
      {rows.length === 0 && <p className="text-xs text-dark-600">No overdue tasks</p>}
      {rows.map(r => (
        <div key={r.id} className="flex items-center gap-2 text-xs py-0.5 border-b border-dark-800">
          <span className="flex-1 text-dark-200 truncate">{r.title}</span>
          <span className="text-red-400">{r.due_date?.slice(0,10)}</span>
        </div>
      ))}
    </div>
  );
}

function RecentActivityWidget({ data }: { data: unknown }) {
  const rows = data as Array<{ id: string; action: string; task_title: string; actor_name: string; created_at: string }> | null;
  if (!rows) return <div className="space-y-2">{[0,1,2].map(i => <SkeletonBar key={i} />)}</div>;
  return (
    <div className="space-y-1 overflow-y-auto max-h-40">
      {rows.map(r => (
        <div key={r.id} className="flex items-start gap-1.5 text-xs py-0.5">
          <span className="text-dark-500 shrink-0">{r.actor_name}</span>
          <span className="text-dark-600">{r.action.replace('_', ' ')}</span>
          <span className="text-dark-300 truncate">{r.task_title}</span>
        </div>
      ))}
      {rows.length === 0 && <p className="text-xs text-dark-600">No recent activity</p>}
    </div>
  );
}

function GoalProgressWidget({ data }: { data: unknown }) {
  const d = data as { title: string; targets: Array<{ title: string; current_value: number; target_value: number }>; overall_progress: number } | null;
  if (!d) return <SkeletonBar />;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-dark-200 truncate">{d.title}</span>
        <span className="text-xs text-pulse-400">{d.overall_progress}%</span>
      </div>
      <div className="w-full bg-dark-700 rounded-full h-2">
        <div className="h-full bg-pulse-500 rounded-full transition-all" style={{ width: `${d.overall_progress}%` }} />
      </div>
      {(d.targets || []).map((t, i) => {
        const pct = t.target_value > 0 ? Math.min(100, (t.current_value / t.target_value) * 100) : 0;
        return (
          <div key={i} className="space-y-0.5">
            <div className="flex justify-between text-xs text-dark-500">
              <span>{t.title}</span>
              <span>{t.current_value}/{t.target_value}</span>
            </div>
            <div className="w-full bg-dark-700 rounded-full h-1">
              <div className="h-full bg-violet-500 rounded-full" style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CompletionTrendWidget({ data }: { data: unknown }) {
  const rows = data as Array<{ day: string; count: number }> | null;
  if (!rows) return <SkeletonBar />;
  return <Sparkline points={rows.map(r => r.count)} color="#6366f1" />;
}

const WIDGET_REGISTRY: Record<string, React.ComponentType<{ widget: Widget; data: unknown }>> = {
  task_counter: TaskCounterWidget,
  status_chart: ({ data }) => <StatusChartWidget data={data} />,
  assignee_chart: ({ data }) => <AssigneeChartWidget data={data} />,
  priority_chart: ({ data }) => <PriorityChartWidget data={data} />,
  burndown: ({ data }) => <BurndownWidget data={data} />,
  velocity: ({ data }) => <VelocityWidget data={data} />,
  time_logged: ({ data }) => <TimeLoggedWidget data={data} />,
  overdue_list: ({ data }) => <OverdueListWidget data={data} />,
  recent_activity: ({ data }) => <RecentActivityWidget data={data} />,
  goal_progress: ({ data }) => <GoalProgressWidget data={data} />,
  completion_trend: ({ data }) => <CompletionTrendWidget data={data} />,
};

export default function WidgetRenderer({ widget, data }: { widget: Widget; data: unknown }) {
  const Component = WIDGET_REGISTRY[widget.widget_type];
  if (!Component) return <div className="text-xs text-dark-600">Unknown widget type: {widget.widget_type}</div>;
  return <Component widget={widget} data={data} />;
}
