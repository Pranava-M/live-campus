import { motion } from "framer-motion";
import { Bus, CalendarDays, ChevronsUpDown, Radio, SearchCheck, Settings, ShieldCheck } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { AccountMenu, Avatar } from "./AccountMenu";

const ITEMS = [
  { to: "/", label: "Live", short: "Live", icon: Radio, end: true },
  { to: "/shuttle", label: "Shuttle", short: "Shuttle", icon: Bus },
  { to: "/lost-found", label: "Lost and found", short: "Lost", icon: SearchCheck },
  { to: "/events", label: "Events", short: "Events", icon: CalendarDays },
  { to: "/settings", label: "Settings", short: "Settings", icon: Settings },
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
  const items = user?.role === "ADMIN" ? [...ITEMS, { to: "/admin", label: "Admin", short: "Admin", icon: ShieldCheck }] : ITEMS;
  // Signed-out visitors only see the public views; the rest needs an account.
  const visible = user ? items : ITEMS.slice(0, 2);
  // The phone tab bar has room for five; Settings lives in the account menu there.
  const mobile = items.filter((i) => i.to !== "/settings" && i.to !== "/admin");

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
            <AccountMenu placement="up">
              <span className="flex items-center gap-3 rounded-panel p-2 text-left transition-colors hover:bg-sunken">
                <Avatar name={user.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{user.name}</span>
                  <span className="block truncate text-xs text-muted">{user.rollNumber ?? user.email}</span>
                </span>
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              </span>
            </AccountMenu>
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
          {user ? (
            <AccountMenu placement="down">
              <span className="block rounded-full" aria-label="Account menu">
                <Avatar name={user.name} size="sm" />
              </span>
            </AccountMenu>
          ) : (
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
          {mobile.map(({ to, short, icon: Icon, end }) => (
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
              <span className="truncate">{short}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
