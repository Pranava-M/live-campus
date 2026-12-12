import { lazy, Suspense, type ReactNode } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { RequireAdmin, RequireAuth } from "./components/guards";
import { CheckEmail, ForgotPassword, Login, Register, ResetPassword, Verify } from "./pages/AuthPages";
import CheckInByCode from "./pages/CheckInByCode";
import Events from "./pages/Events";
import Home from "./pages/Home";
import LostFound from "./pages/LostFound";
import Settings from "./pages/Settings";

// Loaded only when opened, so the map library and admin tools don't slow down the first page.
const Admin = lazy(() => import("./pages/Admin"));
const Drive = lazy(() => import("./pages/Drive"));
const Shuttles = lazy(() => import("./pages/Shuttles"));

function Lazy({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="grid min-h-[40dvh] place-items-center text-muted" role="status">Loading…</div>}>
      {children}
    </Suspense>
  );
}

function NotFound() {
  return (
    <div className="pt-12">
      <h1 className="text-5xl font-semibold">Page not found</h1>
      <p className="mb-6 mt-3 text-muted">That address doesn't lead anywhere.</p>
      <Link to="/" className="btn-primary">
        Back to the live view
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      {/* Sign-in screens stand alone, without the app's navigation. */}
      <Route path="login" element={<Login />} />
      <Route path="register" element={<Register />} />
      <Route path="check-email" element={<CheckEmail />} />
      <Route path="verify" element={<Verify />} />
      <Route path="forgot-password" element={<ForgotPassword />} />
      <Route path="reset-password" element={<ResetPassword />} />
      {/* The driver's page: no account needed, the secret link is the permission. */}
      <Route path="drive/:token" element={<Lazy><Drive /></Lazy>} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="shuttle" element={<Lazy><Shuttles /></Lazy>} />
        <Route element={<RequireAuth />}>
          <Route path="c/:code" element={<CheckInByCode />} />
          <Route path="lost-found" element={<LostFound />} />
          <Route path="events" element={<Events />} />
          <Route path="settings" element={<Settings />} />
          <Route element={<RequireAdmin />}>
            <Route path="admin" element={<Lazy><Admin /></Lazy>} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
