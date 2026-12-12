import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";

function Splash() {
  return (
    <div className="grid min-h-[40dvh] place-items-center text-muted" role="status">
      Loading…
    </div>
  );
}

export function RequireAuth() {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Splash />;
  if (!user) {
    return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  }
  return <Outlet />;
}

export function RequireAdmin() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (user?.role !== "ADMIN") return <Navigate to="/" replace />;
  return <Outlet />;
}
