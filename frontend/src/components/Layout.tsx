import { motion } from "framer-motion";
import { CalendarDays, Radio, SearchCheck, Settings, ShieldCheck } from "lucide-react";
import { NavLink, Outlet, Link } from "react-router-dom";
import { useAuth } from "../lib/auth";

const ITEMS = [
  { to: "/", label: "Live", icon: Radio, end: true },
  { to: "/lost-found", label: "Lost and found", icon: SearchCheck },
  { to: "/events", label: "Events", icon: CalendarDays },
  { to: "/settings", label: "Settings", icon: Settings },
];

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Live Campus home">
      <img src="/icon.svg" alt="" className="h-9 w-9" />
      <span className="font-display text-xl font-semibold tracking-tight">Live Campus</span>
    </Link>
  );
}

export function Layout() {
  const { user } = useAuth();
  const items = user?.role === "ADMIN" ? [...ITEMS, { to: "/admin", label: "Admin", icon: ShieldCheck }] : ITEMS;
  // Signed-out visitors only see the public live view; the other areas need an account.
  const visible = user ? items : ITEMS.slice(0, 1);

  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line px-5 py-6 md:flex">
        <Brand />
        <nav className="mt-10 flex flex-col gap-1" aria-label="Main">
          {visible.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors ${
                  isActive ? "text-accent" : "text-muted hover:text-ink"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="nav-pill"
                      className="absolute inset-0 rounded-full bg-accent/10"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    />
                  )}
                  <Icon className="relative h-5 w-5" aria-hidden />
                  <span className="relative">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto">
          {user ? (
            <Link to="/settings" className="flex items-center gap-3 rounded-panel p-2 hover:bg-sunken">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/15 font-display text-lg font-semibold text-accent">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{user.name}</span>
                <span className="block truncate text-xs text-muted">{user.email}</span>
              </span>
            </Link>
          ) : (
            <div className="flex flex-col gap-2">
              <Link to="/register" className="btn-primary">
                Create account
              </Link>
              <Link to="/login" className="btn-quiet">
                Sign in
              </Link>
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between px-5 pt-5 md:hidden">
          <Brand />
          {!user && (
            <Link to="/login" className="btn-quiet !px-4 !py-2">
              Sign in
            </Link>
          )}
        </header>
        <main className="flex-1 px-5 pb-32 pt-6 md:px-10 md:pb-16 md:pt-10">
          <Outlet />
        </main>
      </div>

      {user && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-line bg-bg/90 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur md:hidden"
        >
          {visible.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold ${
                  isActive ? "text-accent" : "text-muted"
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              <span className="truncate">{label === "Lost and found" ? "Lost" : label}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
