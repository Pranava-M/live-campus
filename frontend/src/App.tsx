import { Link, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { RequireAdmin, RequireAuth } from "./components/guards";
import Admin from "./pages/Admin";
import { CheckEmail, Login, Register, Verify } from "./pages/AuthPages";
import CheckInByCode from "./pages/CheckInByCode";
import Events from "./pages/Events";
import Home from "./pages/Home";
import LostFound from "./pages/LostFound";
import Settings from "./pages/Settings";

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
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route element={<RequireAuth />}>
          <Route path="c/:code" element={<CheckInByCode />} />
          <Route path="lost-found" element={<LostFound />} />
          <Route path="events" element={<Events />} />
          <Route path="settings" element={<Settings />} />
          <Route element={<RequireAdmin />}>
            <Route path="admin" element={<Admin />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
