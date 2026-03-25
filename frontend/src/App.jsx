import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import ProjectWizard from './pages/ProjectWizard';
import Stage1Page from './pages/Stage1Page';
import Stage2Page from './pages/Stage2Page';
import GuidelinesPage from './pages/GuidelinesPage';
import Stage3Page from './pages/Stage3Page';
import Stage4Page from './pages/Stage4Page';
import SavedSlidesPage from './pages/SavedSlidesPage';
import SavedSlidesLandingPage from './pages/SavedSlidesLandingPage';
import ExportsPage from './pages/ExportsPage';
import AdminPanel from './pages/AdminPanel';
import AIManagementPage from './pages/AIManagementPage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-paper">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="projects/new" element={<ProjectWizard />} />
        <Route path="projects/:id/wizard" element={<ProjectWizard />} />
        <Route path="projects/:id/stage1" element={<Stage1Page />} />
        <Route path="projects/:id/stage2" element={<Stage2Page />} />
        <Route path="projects/:id/guidelines" element={<GuidelinesPage />} />
        <Route path="projects/:id/stage3" element={<Stage3Page />} />
        <Route path="projects/:id/stage4" element={<Stage4Page />} />
        <Route path="projects/:id/saved-slides" element={<SavedSlidesPage />} />
        <Route path="saved-slides" element={<SavedSlidesLandingPage />} />
        <Route path="projects/:id/exports" element={<ExportsPage />} />
        <Route path="admin" element={<Navigate to="/admin/users" replace />} />
        <Route path="admin/:tab" element={<AdminPanel />} />
        <Route path="ai-management" element={<AIManagementPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
