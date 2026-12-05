import { Navigate, Route, Routes } from 'react-router-dom';
import { Shell } from './shell/Shell';
import { HomePage } from './features/home/HomePage';
import { ClassroomPage } from './features/classroom/ClassroomPage';
import { SubjectPage } from './features/classroom/SubjectPage';
import { MePage } from './features/me/MePage';
import { PracticePage } from './features/practice/PracticePage';
import { NotesPage } from './features/notes/NotesPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/today" element={<HomePage />} />
        <Route path="/classroom" element={<ClassroomPage />} />
        <Route path="/classroom/:subjectId" element={<SubjectPage />} />
        <Route path="/me" element={<MePage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/notes/:fileId" element={<NotesPage />} />
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Route>
      {/* Practice is full screen, no chrome. */}
      <Route path="/practice/:nodeId" element={<PracticePage />} />
    </Routes>
  );
}
