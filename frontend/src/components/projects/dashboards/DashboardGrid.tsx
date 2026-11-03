import { useState } from 'react';
import { Widget, useDashboardStore } from '../../../stores/dashboardStore';
import WidgetRenderer from './WidgetRenderer';
import toast from 'react-hot-toast';

interface Props {
  dashboardId: string;
  widgets: Widget[];
  widgetData: Record<string, unknown>;
  onAddWidget: () => void;
}

function WidgetCard({
  widget,
  data,
  dashboardId,
  onDelete,
}: {
  widget: Widget;
  data: unknown;
  dashboardId: string;
  onDelete: () => void;
}) {
  const { updateWidget } = useDashboardStore();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(widget.title);
  const p = widget.position || { x: 0, y: 0, w: 4, h: 3 };

  const handleTitleSave = async () => {
    if (!title.trim()) return;
    try {
      await updateWidget(dashboardId, widget.id, { title: title.trim() });
    } catch {
      toast.error('Failed to update widget');
    }
    setEditing(false);
  };

  return (
    <div
      className="bg-dark-800 border border-dark-700 rounded-xl p-3 flex flex-col overflow-hidden group relative"
      style={{
        gridColumn: `${p.x + 1} / span ${p.w}`,
        gridRow: `${p.y + 1} / span ${p.h}`,
      }}
    >
      {/* Widget header */}
      <div className="flex items-center justify-between mb-2 flex-shrink-0">
        {editing ? (
          <input
            autoFocus
            value={title}
            onChange={e => setTitle(e.target.value)}
            onBlur={handleTitleSave}
            onKeyDown={e => { if (e.key === 'Enter') handleTitleSave(); if (e.key === 'Escape') { setTitle(widget.title); setEditing(false); } }}
            className="text-xs font-medium bg-dark-700 border border-pulse-500 rounded px-2 py-0.5 text-dark-100 focus:outline-none flex-1"
          />
        ) : (
          <h3 className="text-xs font-medium text-dark-400 truncate flex-1">{widget.title}</h3>
        )}
        {/* Actions - show on hover */}
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity ml-1">
          <button
            onClick={() => setEditing(true)}
            className="w-5 h-5 flex items-center justify-center text-dark-500 hover:text-dark-200 rounded transition-colors text-xs"
            title="Edit title"
          >
            ✎
          </button>
          <button
            onClick={onDelete}
            className="w-5 h-5 flex items-center justify-center text-dark-600 hover:text-red-400 rounded transition-colors text-xs"
            title="Delete widget"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Widget content */}
      <div className="flex-1 overflow-hidden">
        <WidgetRenderer widget={widget} data={data} />
      </div>
    </div>
  );
}

export default function DashboardGrid({ dashboardId, widgets, widgetData, onAddWidget }: Props) {
  const { deleteWidget } = useDashboardStore();

  const handleDelete = async (widgetId: string) => {
    try {
      await deleteWidget(dashboardId, widgetId);
      toast.success('Widget removed');
    } catch {
      toast.error('Failed to remove widget');
    }
  };

  if (!widgets.length) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center">
        <div className="text-4xl mb-3">📊</div>
        <p className="text-dark-400 text-sm mb-2">No widgets yet</p>
        <p className="text-dark-600 text-xs mb-4">Add widgets to visualize your project data</p>
        <button
          onClick={onAddWidget}
          className="px-4 py-2 bg-pulse-600 hover:bg-pulse-500 text-white text-sm rounded-lg transition-colors"
        >
          + Add Widget
        </button>
      </div>
    );
  }

  return (
    <div
      className="grid gap-3 p-4"
      style={{
        gridTemplateColumns: 'repeat(12, 1fr)',
        gridAutoRows: '80px',
      }}
    >
      {widgets.map(w => (
        <WidgetCard
          key={w.id}
          widget={w}
          data={widgetData[w.id]}
          dashboardId={dashboardId}
          onDelete={() => handleDelete(w.id)}
        />
      ))}
    </div>
  );
}
