import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjectStore, Space, Board } from '../../stores/projectStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import api from '../../services/api';
import toast from 'react-hot-toast';
import TemplateSelector from '../../components/projects/TemplateSelector';
import ImportFromChannelModal from '../../components/projects/ImportFromChannelModal';

export default function ProjectsPage() {
  const navigate = useNavigate();
  const { spaces, loadingSpaces, fetchSpaces, createSpace, createBoard } = useProjectStore();
  const { workspace } = useWorkspaceStore();
  const [creating, setCreating] = useState<'space' | 'board' | null>(null);
  const [newName, setNewName] = useState('');
  const [targetSpaceId, setTargetSpaceId] = useState('');
  const [migrating, setMigrating] = useState(false);
  const [hasMigrated, setHasMigrated] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showImport, setShowImport] = useState(false);

  useEffect(() => {
    if (workspace?.id) {
      fetchSpaces(workspace.id);
    }
  }, [workspace?.id]);

  const handleMigrate = async () => {
    if (!workspace?.id) return;
    setMigrating(true);
    try {
      const res = await api.post('/boards/migrate', { workspace_id: workspace.id });
      toast.success(res.data.message || 'Tasks migrated');
      setHasMigrated(true);
      await fetchSpaces(workspace.id);
      // Redirect to the default board
      const boardId = res.data.data?.boardId;
      if (boardId) navigate(`/app/projects/board/${boardId}`);
    } catch {
      toast.error('Migration failed');
    } finally {
      setMigrating(false);
    }
  };

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      if (creating === 'space' && workspace?.id) {
        await createSpace(workspace.id, newName.trim());
        toast.success('Space created');
      } else if (creating === 'board' && targetSpaceId) {
        const board = await createBoard(targetSpaceId, newName.trim());
        toast.success('Board created');
        navigate(`/app/projects/board/${board.id}`);
      }
      setCreating(null);
      setNewName('');
    } catch {
      toast.error('Failed to create');
    }
  };

  if (loadingSpaces) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-pulse-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-dark-100">Projects</h1>
            <p className="text-dark-500 text-sm mt-0.5">Manage work across all your spaces and boards</p>
          </div>
          <div className="flex gap-2">
            {spaces.length === 0 && !hasMigrated && (
              <button
                onClick={handleMigrate}
                disabled={migrating}
                className="px-4 py-2 bg-dark-800 hover:bg-dark-700 border border-dark-600 text-dark-200 text-sm rounded-lg transition-colors disabled:opacity-50"
              >
                {migrating ? 'Migrating...' : 'Import existing tasks'}
              </button>
            )}
            <button
              onClick={() => setShowImport(true)}
              className="px-3 py-2 text-sm text-dark-400 hover:text-dark-200 hover:bg-dark-800 border border-dark-700 rounded-lg transition-colors"
              title="Import action items from a chat channel"
            >
              ✨ Import from chat
            </button>
            <button
              onClick={() => setCreating('space')}
              className="px-4 py-2 bg-pulse-600 hover:bg-pulse-500 text-white text-sm rounded-lg transition-colors"
            >
              + New Space
            </button>
          </div>
        </div>

        {/* My Work shortcut */}
        <div
          onClick={() => navigate('/app/my-work')}
          className="flex items-center gap-3 p-4 bg-dark-800/50 hover:bg-dark-800 border border-dark-700 rounded-xl cursor-pointer transition-colors group"
        >
          <div className="w-10 h-10 rounded-lg bg-pulse-900/40 border border-pulse-800 flex items-center justify-center text-pulse-400 text-lg">
            ✓
          </div>
          <div>
            <p className="text-sm font-medium text-dark-200 group-hover:text-dark-100 transition-colors">My Work</p>
            <p className="text-xs text-dark-500">All tasks assigned to you across all boards</p>
          </div>
          <span className="ml-auto text-dark-600 group-hover:text-dark-400 transition-colors">→</span>
        </div>

        {/* Spaces + Boards tree */}
        {spaces.length === 0 ? (
          <div className="text-center py-16 space-y-4">
            <div className="text-4xl">🚀</div>
            <div>
              <p className="text-dark-300 font-medium">No spaces yet</p>
              <p className="text-dark-500 text-sm mt-1">Create your first space to get started, or import your existing tasks.</p>
            </div>
            <div className="flex gap-3 justify-center">
              <button onClick={handleMigrate} disabled={migrating} className="px-4 py-2 bg-dark-800 hover:bg-dark-700 border border-dark-700 text-dark-200 text-sm rounded-lg transition-colors disabled:opacity-50">
                {migrating ? 'Importing...' : 'Import existing tasks'}
              </button>
              <button onClick={() => setCreating('space')} className="px-4 py-2 bg-pulse-600 hover:bg-pulse-500 text-white text-sm rounded-lg transition-colors">
                Create a Space
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {spaces.map((space: Space) => (
              <SpaceCard
                key={space.id}
                space={space}
                onBoardClick={boardId => navigate(`/app/projects/board/${boardId}`)}
                onAddBoard={() => { setCreating('board'); setTargetSpaceId(space.id); }}
              />
            ))}
            <button
              onClick={() => setCreating('space')}
              className="w-full py-3 border border-dashed border-dark-700 hover:border-dark-500 text-dark-500 hover:text-dark-300 text-sm rounded-xl transition-colors"
            >
              + Add Space
            </button>
          </div>
        )}
      </div>

      {/* Create modal */}
      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setCreating(null)}>
          <div className="bg-dark-900 border border-dark-700 rounded-xl p-5 w-80 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-medium text-dark-100 mb-3">
              {creating === 'space' ? 'New Space' : 'New Board'}
            </h3>
            <input
              autoFocus
              type="text"
              placeholder={creating === 'space' ? 'Space name...' : 'Board name...'}
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCreate(); if (e.key === 'Escape') setCreating(null); }}
              className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => setCreating(null)} className="text-sm text-dark-400 hover:text-dark-200 px-3 py-1.5">Cancel</button>
              {creating === 'board' && (
                <button
                  onClick={() => { setCreating(null); setShowTemplates(true); }}
                  className="text-sm text-pulse-400 hover:text-pulse-300 border border-pulse-700 px-3 py-1.5 rounded-lg transition-colors"
                >
                  Use Template
                </button>
              )}
              <button onClick={handleCreate} className="text-sm bg-pulse-600 hover:bg-pulse-500 text-white px-4 py-1.5 rounded-lg transition-colors">Create</button>
            </div>
          </div>
        </div>
      )}

      {/* Import from channel */}
      {showImport && (
        <ImportFromChannelModal onClose={() => setShowImport(false)} />
      )}

      {/* Template selector */}
      {showTemplates && workspace?.id && targetSpaceId && (
        <TemplateSelector
          workspaceId={workspace.id}
          spaceId={targetSpaceId}
          onSelect={(boardId, _boardName) => {
            setShowTemplates(false);
            navigate(`/app/projects/board/${boardId}`);
          }}
          onClose={() => setShowTemplates(false)}
        />
      )}
    </div>
  );
}

function SpaceCard({ space, onBoardClick, onAddBoard }: {
  space: Space;
  onBoardClick: (boardId: string) => void;
  onAddBoard: () => void;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="bg-dark-800/30 border border-dark-700 rounded-xl overflow-hidden">
      <div
        className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-dark-800/50 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="text-dark-500 text-xs">{expanded ? '▼' : '▶'}</span>
        <span className="text-lg">{space.icon || '📁'}</span>
        <span className="font-medium text-dark-200">{space.name}</span>
        <span className="text-xs text-dark-500">({space.boards?.length || 0} boards)</span>
        {space.is_private && <span className="text-xs text-dark-600">🔒</span>}
      </div>

      {expanded && (
        <div className="px-4 pb-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {(space.boards || []).map((board: Board) => (
            <button
              key={board.id}
              onClick={() => onBoardClick(board.id)}
              className="flex items-center gap-2.5 p-3 bg-dark-800 hover:bg-dark-750 border border-dark-700 hover:border-dark-600 rounded-lg text-left transition-all group"
            >
              <span className="text-base">{board.icon || '⬡'}</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-dark-200 group-hover:text-dark-100 truncate">{board.name}</p>
                {board.is_default && <p className="text-[10px] text-dark-500">Default board</p>}
              </div>
              <span className="text-dark-600 group-hover:text-dark-400 text-xs">→</span>
            </button>
          ))}
          <button
            onClick={onAddBoard}
            className="flex items-center gap-2 p-3 border border-dashed border-dark-700 hover:border-dark-600 rounded-lg text-dark-500 hover:text-dark-300 text-sm transition-colors"
          >
            + New Board
          </button>
        </div>
      )}
    </div>
  );
}
