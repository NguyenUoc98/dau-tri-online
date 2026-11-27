import React from 'react';
import PlayStage from './pages/PlayStage.jsx';
import AdminPage from './pages/AdminPage.jsx';

export default function App() {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const isAdmin = path.startsWith('/admin') && params.get('view') !== 'stage';
  return isAdmin ? <AdminPage /> : <PlayStage />;
}
