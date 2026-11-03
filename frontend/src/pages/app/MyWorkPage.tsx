import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Task } from '../../stores/taskStore';
import { format } from 'date-fns';

type GroupBy = 'status' | 'date' | 'board';

export default function MyWorkPage() {
  const navigate = useNavigate();
  const [grouped, setGrouped] = useState<Record<string, Task[]>>({});
  const [loading, setLoading] = useState(true);
  const [groupBy, setGroupBy] = useState<GroupBy>('date');

  useEffect(() => {
    fetchMyWork();
  }, [groupBy]);

  const fetchMyWork = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/projects/my-work?group_by=${groupBy}`);
      setGrouped(res.data.data || {});
    } finally {
      setLoading(false);
    }
  };

  const GROUP_ORDER: Record<GroupBy, string[]> = {
    date: ['Overdue', 'Today', 'Upcoming', 'Unscheduled'],
    status: ['Done', 'In Progress', 'To Do', 'No Status'],
    board: [],
  };

  const sectionOrder = groupBy !== 'board' ? GROUP_ORDER[groupBy] : Object.keys(grouped);
  const allKeys = [...new Set([...sectionOrder, ...Object.keys(grouped)])];

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-pulse-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-dark-100">My Work</h1>
            <p className="text-dark-500 text-sm mt-0.5">Tasks assigned to you across all boards</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-dark-500">Group by:</span>
            <select
              value={groupBy}
              onChange={e => setGroupBy(e.target.value as GroupBy)}
              className="bg-dark-800 border border-dark-700 rounded-lg px-3 py-1.5 text-sm text-dark-200 focus:outline-none"
            >
              <option value="date">Date</option>
              <option value="status">Status</option>
              <option value="board">Board</option>
            </select>
          </div>
        </div>

        {allKeys.map(key => {
          const tasks = grouped[key];
          if (!tasks?.length) return null;

          return (
            <div key={key}>
              <h2 className={`text-sm font-semibold mb-2 flex items-center gap-2 ${
                key === 'Overdue' ? 'text-red-400' : 'text-dark-300'
              }`}>
                {key === 'Overdue' && <span>⚠</span>}
                {key}
                <span className="text-xs font-normal text-dark-500">({tasks.length})</span>
              </h2>
              <div className="space-y-1">
                {tasks.map((task: Task) => (
                  <div
                    key={task.id}
                    onClick={() => navigate(`/app/projects/board/${task.board_id}`, { state: { openTaskId: task.id } })}
                    className="flex items-center gap-3 p-3 bg-dark-800/50 hover:bg-dark-800 border border-dark-700 rounded-lg cursor-pointer transition-colors group"
                  >
                    <div
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: (task as unknown as { status_color?: string }).status_color || '#64748b' }}
                    />
                    <span className="flex-1 text-sm text-dark-200 group-hover:text-dark-100 truncate">{task.title}</span>
                    <div className="flex items-center gap-2 text-xs text-dark-500 flex-shrink-0">
                      {task.board_name && <span className="bg-dark-700 px-1.5 py-0.5 rounded">{task.board_name}</span>}
                      {task.due_date && (
                        <span className={new Date(task.due_date) < new Date() ? 'text-red-400' : ''}>
                          {format(new Date(task.due_date), 'MMM d')}
                        </span>
                      )}
                      <span className={`capitalize ${
                        task.priority === 'urgent' ? 'text-red-400' :
                        task.priority === 'high' ? 'text-orange-400' : ''
                      }`}>{task.priority !== 'normal' ? task.priority : ''}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {Object.keys(grouped).length === 0 && (
          <div className="text-center py-16 space-y-3">
            <div className="text-4xl">✨</div>
            <p className="text-dark-300 font-medium">No tasks assigned to you</p>
            <p className="text-dark-500 text-sm">Great work! You have nothing on your plate.</p>
          </div>
        )}
      </div>
    </div>
  );
}
