import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Home } from '../features/home/Home';
import { SessionPage } from '../features/lobby/SessionPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/e/:code" element={<SessionPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
