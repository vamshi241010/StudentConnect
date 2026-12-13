import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppLayout } from './components/AppLayout';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { StudentWorkspacePage } from './pages/StudentWorkspacePage';
import { CoordinatorWorkspacePage } from './pages/CoordinatorWorkspacePage';
import { AdminWorkspacePage } from './pages/AdminWorkspacePage';
function RootEntry() {
    const { user, loading } = useAuth();
    if (loading) {
        return (<div className="min-h-screen bg-[#ebebec] dark:bg-[#181a1e] flex items-center justify-center text-sm text-[#646b68]">
        Loading StudentConnect...
      </div>);
    }
    if (!user) {
        return <LandingPage />;
    }
    if (user.mustChangePassword) {
        return <Navigate to="/change-password" replace/>;
    }
    return <AppLayout />;
}
function RoleWorkspaceHome() {
    const { user } = useAuth();
    if (!user)
        return null;
    if (user.role === 'coordinator')
        return <CoordinatorWorkspacePage key={user.id}/>;
    if (user.role === 'admin')
        return <AdminWorkspacePage key={user.id}/>;
    return <StudentWorkspacePage key={user.id}/>;
}
function RequirePasswordChangeGuard({ children }) {
    const { user, loading } = useAuth();
    if (loading)
        return null;
    if (!user)
        return <Navigate to="/login" replace/>;
    return <>{children}</>;
}
export default function App() {
    return (<ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />}/>
            <Route path="/change-password" element={<RequirePasswordChangeGuard>
                  <ChangePasswordPage />
                </RequirePasswordChangeGuard>}/>
            <Route path="/" element={<RootEntry />}>
              <Route index element={<RoleWorkspaceHome />}/>
              <Route path="*" element={<Navigate to="/" replace/>}/>
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>);
}
