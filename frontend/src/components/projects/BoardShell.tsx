import { useEffect, useState } from 'react';
import { useProjectStore, BoardView } from '../../stores/projectStore';
import { useTaskStore } from '../../stores/taskStore';
import { useViewStore } from '../../stores/viewStore';
import ViewSwitcher from './ViewSwitcher';
import FilterBar from './FilterBar';
import KanbanView from './views/KanbanView';
import TableView from './views/TableView';
import CalendarView from './views/CalendarView';
import TimelineView from './views/TimelineView';
import WorkloadView from './views/WorkloadView';
import FormView from './views/FormView';
import ChartView from './views/ChartView';
import TaskDetailPanel from './TaskDetail/TaskDetailPanel';
import BoardAutomations from './BoardAutomations';
import SprintPanel from './SprintPanel';
import QuickAddTaskModal from './QuickAddTaskModal';
import wsClient from '../../services/websocket';
import toast from 'react-hot-toast';
import api from '../../services/api';

interface Props {
  boardId: string;
}

export default function BoardShell({ boardId }: Props) {
  const { currentBoard, fetchBoard, loadingBoard, createGroup } = useProjectStore();
  const { fetchBoardTasks, updateTaskInBoard, removeTaskFromBoard, addTaskToBoard } = useTaskStore();
  const { setActiveView, activeViewId, activeViewType } = useViewStore();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [showAutomations, setShowAutomations] = useState(false);
  const [showSprintPanel, setShowSprintPanel] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  // AI state
  const [aiAvailable, setAiAvailable] = useState(true);
  const [standupLoading, setStandupLoading] = useState(false);
  const [showStandupModal, setShowStandupModal] = useState(false);
  const [standupResult, setStandupResult] = useState<{ summary: string } | null>(null);

  useEffect(() => {
    fetchBoard(boardId);
    fetchBoardTasks(boardId);
    wsClient.send('board.subscribe', { board_id: boardId });
    return () => { wsClient.send('board.unsubscribe', { board_id: boardId }); };
  }, [boardId]);

  // Activate default view once board loads
  useEffect(() => {
    if (currentBoard && !activeViewId) {
      const defaultView = currentBoard.views.find(v => v.is_default) || currentBoard.views[0];
      if (defaultView) setActiveView(defaultView);
    }
  }, [currentBoard?.id]);

  // WebSocket: subscribe to task events
  useEffect(() => {
    const handlers: Array<() => void> = [];

    handlers.push(wsClient.on('task.created', (payload: Record<string, unknown>) => {
      const task = payload.task as Parameters<typeof addTaskToBoard>[0];
      if (task?.board_id === boardId) addTaskToBoard(task);
    }));
    handlers.push(wsClient.on('task.updated', (payload: Record<string, unknown>) => {
      const task = payload.task as Parameters<typeof updateTaskInBoard>[0];
      if (task) updateTaskInBoard(task);
    }));
    handlers.push(wsClient.on('task.deleted', (payload: Record<string, unknown>) => {
      removeTaskFromBoard(boardId, payload.taskId as string);
    }));
    handlers.push(wsClient.on('board.statuses_changed', () => fetchBoard(boardId)));
    handlers.push(wsClient.on('board.groups_changed', () => fetchBoard(boardId)));
    handlers.push(wsClient.on('board.fields_changed', () => fetchBoard(boardId)));

    return () => handlers.forEach(off => off());
  }, [boardId]);

  const handleViewChange = (view: BoardView) => {
    setActiveView(view);
  };

  // Q key — quick-create task in this board
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement).isContentEditable) return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        setShowQuickAdd(true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    try {
      await createGroup(boardId, newGroupName.trim());
      setNewGroupName('');
      setShowNewGroup(false);
    } catch {
      toast.error('Failed to create group');
    }
  };

  const handleDuplicate = async () => {
    const name = window.prompt(`Duplicate "${currentBoard?.name}" as:`, `${currentBoard?.name} (copy)`);
    if (name === null) return; // cancelled
    const withTasksAnswer = window.confirm('Copy tasks into the duplicate board?');
    setDuplicating(true);
    try {
      await api.post(`/boards/${boardId}/duplicate`, { name: name.trim() || undefined, withTasks: withTasksAnswer });
      toast.success('Board duplicated');
    } catch {
      toast.error('Failed to duplicate board');
    } finally {
      setDuplicating(false);
    }
  };

  const handleStandup = async () => {
    setStandupLoading(true);
    try {
      const res = await api.post('/ai/standup', { boardId });
      setStandupResult(res.data.data);
      setShowStandupModal(true);
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { aiUnavailable?: boolean } } };
      if (e.response?.status === 503 || e.response?.data?.aiUnavailable) {
        setAiAvailable(false);
        toast.error('AI not configured');
      } else {
        toast.error('Standup failed');
      }
    } finally {
      setStandupLoading(false);
    }
  };

  if (loadingBoard && !currentBoard) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="animate-spin w-8 h-8 border-2 border-pulse-500 border-t-transparent rounded-full mx-auto" />
          <p className="text-dark-500 text-sm">Loading board...</p>
        </div>
      </div>
    );
  }

  if (!currentBoard) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-dark-500">Board not found</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Board header */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-dark-700 bg-dark-900 flex-shrink-0">
        <div className="flex items-center gap-3">
          {currentBoard.icon && <span className="text-xl">{currentBoard.icon}</span>}
          <div>
            <h1 className="text-lg font-semibold text-dark-100">{currentBoard.name}</h1>
            {currentBoard.description && (
              <p className="text-xs text-dark-500 mt-0.5">{currentBoard.description}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {aiAvailable && (
            <button
              onClick={handleStandup}
              disabled={standupLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-dark-400 hover:text-dark-200 hover:bg-dark-800 border border-dark-700 rounded-lg transition-colors disabled:opacity-50"
            >
              <span>✨</span>
              <span>{standupLoading ? '...' : 'Standup'}</span>
            </button>
          )}
          <button
            onClick={handleDuplicate}
            disabled={duplicating}
            title="Duplicate board"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-dark-400 hover:text-dark-200 hover:bg-dark-800 border border-dark-700 rounded-lg transition-colors disabled:opacity-50"
          >
            <span>{duplicating ? '⏳' : '⎘'}</span>
            <span>{duplicating ? 'Duplicating...' : 'Duplicate'}</span>
          </button>
          <button
            onClick={() => setShowSprintPanel(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-dark-400 hover:text-dark-200 hover:bg-dark-800 border border-dark-700 rounded-lg transition-colors"
          >
            <span>🏃</span>
            <span>Sprints</span>
          </button>
          <button
            onClick={() => setShowAutomations(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-dark-400 hover:text-dark-200 hover:bg-dark-800 border border-dark-700 rounded-lg transition-colors"
          >
            <span>⚡</span>
            <span>Automations</span>
          </button>
          <ViewSwitcher boardId={boardId} activeViewId={activeViewId} onViewChange={handleViewChange} />
        </div>
      </div>

      {/* Filter bar */}
      <FilterBar />

      {/* Main content area */}
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-hidden">
          {activeViewType === 'kanban' && (
            <KanbanView
              boardId={boardId}
              onTaskClick={setSelectedTaskId}
              onCreateTask={() => setShowNewGroup(true)}
            />
          )}
          {activeViewType === 'table' && (
            <TableView
              boardId={boardId}
              onTaskClick={setSelectedTaskId}
            />
          )}
          {activeViewType === 'calendar' && (
            <CalendarView boardId={boardId} onTaskClick={setSelectedTaskId} />
          )}
          {activeViewType === 'timeline' && (
            <TimelineView boardId={boardId} onTaskClick={setSelectedTaskId} />
          )}
          {activeViewType === 'workload' && (
            <WorkloadView boardId={boardId} onTaskClick={setSelectedTaskId} />
          )}
          {activeViewType === 'form' && (
            <FormView boardId={boardId} />
          )}
          {activeViewType === 'chart' && (
            <ChartView boardId={boardId} />
          )}
          {!['kanban','table','calendar','timeline','workload','form','chart'].includes(activeViewType) && (
            <div className="flex-1 flex items-center justify-center text-dark-500 text-sm">
              <div className="text-center space-y-2">
                <p className="text-lg">{activeViewType.charAt(0).toUpperCase() + activeViewType.slice(1)} view</p>
                <p className="text-dark-600">Coming soon</p>
              </div>
            </div>
          )}
        </div>

        {/* Task detail side panel */}
        {selectedTaskId && (
          <div className="w-[480px] flex-shrink-0 border-l border-dark-700 overflow-hidden">
            <TaskDetailPanel
              taskId={selectedTaskId}
              onClose={() => setSelectedTaskId(null)}
            />
          </div>
        )}
      </div>

      {/* Quick-add task modal (Q key) */}
      {showQuickAdd && (
        <QuickAddTaskModal defaultBoardId={boardId} onClose={() => { setShowQuickAdd(false); fetchBoardTasks(boardId); }} />
      )}

      {/* Sprint panel */}
      {showSprintPanel && (
        <SprintPanel boardId={boardId} onClose={() => setShowSprintPanel(false)} />
      )}

      {/* Automations side panel */}
      {showAutomations && (
        <BoardAutomations boardId={boardId} onClose={() => setShowAutomations(false)} />
      )}

      {/* AI Standup Modal */}
      {showStandupModal && standupResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={() => setShowStandupModal(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <div className="relative w-full max-w-lg bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-dark-700 flex-shrink-0">
              <h2 className="text-sm font-semibold text-dark-100">✨ AI Standup Summary</h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { navigator.clipboard.writeText(standupResult.summary); toast.success('Copied!'); }}
                  className="text-xs text-dark-500 hover:text-dark-300 px-2 py-1 rounded hover:bg-dark-800 transition-colors"
                >
                  Copy
                </button>
                <button onClick={() => setShowStandupModal(false)} className="text-dark-400 hover:text-dark-200">✕</button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <pre className="text-xs text-dark-300 whitespace-pre-wrap font-sans">{standupResult.summary}</pre>
            </div>
          </div>
        </div>
      )}

      {/* New group modal */}
      {showNewGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowNewGroup(false)}>
          <div className="bg-dark-900 border border-dark-700 rounded-xl p-5 w-80 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-medium text-dark-100 mb-3">New Group</h3>
            <input
              autoFocus
              type="text"
              placeholder="Group name..."
              value={newGroupName}
              onChange={e => setNewGroupName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCreateGroup(); if (e.key === 'Escape') setShowNewGroup(false); }}
              className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => setShowNewGroup(false)} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
              <button onClick={handleCreateGroup} className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-4 py-1.5 rounded-lg transition-colors">Create</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
