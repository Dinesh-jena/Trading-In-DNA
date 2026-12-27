import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import { ProtectedRoute, RoleRoute } from "./components/common/ProtectedRoute";
import AuthPage from "./pages/auth/AuthPage";
import AdminAuthPage from "./pages/auth/AdminAuthPage";
import OwnerAuthPage from "./pages/auth/OwnerAuthPage";
import AppLayout from "./components/layout/AppLayout";
import ClientDashboard from "./pages/client/Dashboard";
import Journal from "./pages/client/Journal";
import LiveSignals from "./pages/client/LiveSignals";
import NotificationsPage from "./pages/client/Notifications";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminClients from "./pages/admin/Clients";
import AdminClientDetail from "./pages/admin/ClientDetail";
import AdminSignalControl from "./pages/admin/SignalControl";
import AdminJournalSettings from "./pages/admin/JournalSettings";
import OwnerDashboard from "./pages/owner/Dashboard";
import OwnerAdminDetail from "./pages/owner/AdminDetail";
import OwnerClientDetail from "./pages/owner/ClientDetail";
import TradingDnaLoader from "./components/common/TradingDnaLoader.jsx";
import RouteTransitionHandler from "./components/common/RouteTransitionHandler.jsx";

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-bg text-text flex items-center justify-center">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  const dest = user.role === "owner" ? "/owner" : user.role === "admin" ? "/admin" : "/client";
  return <Navigate to={dest} replace />;
}

export default function App() {
  return (
    <>
      <TradingDnaLoader />
      <RouteTransitionHandler />
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/signup" element={<AuthPage mode="register" />} />
        <Route path="/admin/login" element={<AdminAuthPage mode="login" />} />
        <Route path="/admin/register" element={<AdminAuthPage mode="register" />} />
        <Route path="/owner-login" element={<OwnerAuthPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route element={<RoleRoute role="client" />}>
              <Route path="/client" element={<ClientDashboard />} />
              <Route path="/client/journal" element={<Journal />} />
              <Route path="/client/live-signals" element={<LiveSignals />} />
              <Route path="/client/notifications" element={<NotificationsPage />} />
            </Route>

            <Route element={<RoleRoute role="admin" />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/clients" element={<AdminClients />} />
              <Route path="/admin/clients/:id" element={<AdminClientDetail />} />
              <Route path="/admin/signals" element={<AdminSignalControl />} />
              <Route path="/admin/journal-settings" element={<AdminJournalSettings />} />
            </Route>

            <Route element={<RoleRoute role="owner" />}>
              <Route path="/owner" element={<OwnerDashboard />} />
              <Route path="/owner/admins/:id" element={<OwnerAdminDetail />} />
              <Route path="/owner/clients/:id" element={<OwnerClientDetail />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </>
  );
}
