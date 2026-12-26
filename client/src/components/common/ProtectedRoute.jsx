import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="min-h-screen bg-bg text-text flex items-center justify-center">Loading...</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

export function RoleRoute({ role }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-bg text-text flex items-center justify-center">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) {
    const dest = user.role === "owner" ? "/owner" : user.role === "admin" ? "/admin" : "/client";
    return <Navigate to={dest} replace />;
  }
  return <Outlet />;
}
