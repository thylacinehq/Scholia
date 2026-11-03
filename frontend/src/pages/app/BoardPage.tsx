import { useParams } from 'react-router-dom';
import BoardShell from '../../components/projects/BoardShell';

export default function BoardPage() {
  const { boardId } = useParams<{ boardId: string }>();
  if (!boardId) return <div className="flex-1 flex items-center justify-center text-dark-500">No board selected</div>;
  return <BoardShell boardId={boardId} />;
}
