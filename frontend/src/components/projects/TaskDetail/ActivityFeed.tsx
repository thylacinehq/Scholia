import { useTaskStore, TaskActivity } from '../../../stores/taskStore';
import { formatDistanceToNow } from 'date-fns';

function formatActivityAction(activity: TaskActivity): string {
  const d = activity.details as Record<string, unknown>;
  switch (activity.action) {
    case 'created': return 'created this task';
    case 'updated': {
      if (d.status_changed) return `changed status`;
      if (d.title) return `renamed task`;
      if (d.priority) return `changed priority to ${(d.priority as Record<string,string>).to}`;
      return 'updated task';
    }
    case 'status_changed': return `changed status`;
    case 'assigned': return 'changed assignees';
    case 'field_changed': return `updated a field`;
    case 'comment_added': return 'added a comment';
    case 'moved': return 'moved this task';
    case 'archived': return 'archived this task';
    case 'recurred_from': return 'created from recurring task';
    default: return activity.action.replace(/_/g, ' ');
  }
}

export default function ActivityFeed() {
  const { selectedTaskActivity } = useTaskStore();

  if (!selectedTaskActivity.length) {
    return <p className="text-sm text-dark-500 py-2">No activity yet.</p>;
  }

  return (
    <div className="space-y-3">
      {selectedTaskActivity.map((a: TaskActivity) => (
        <div key={a.id} className="flex gap-2.5 items-start">
          <div className="w-6 h-6 rounded-full bg-dark-700 flex items-center justify-center text-[10px] font-bold text-dark-400 flex-shrink-0 mt-0.5">
            {a.actor_name?.[0]?.toUpperCase() || '?'}
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-sm text-dark-200">
              <span className="font-medium text-dark-100">{a.actor_name || 'System'}</span>
              {' '}{formatActivityAction(a)}
            </span>
            <span className="text-xs text-dark-500 ml-2">
              {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
