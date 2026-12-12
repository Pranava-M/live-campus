import { AnimatePresence, motion } from "framer-motion";
import { CircleHelp, LogOut, Monitor, Moon, Settings, ShieldCheck, Sun, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useTheme, type ThemeMode } from "../lib/theme";
import { useToast } from "../lib/toast";
import { Modal } from "./Modal";

const THEMES: { id: ThemeMode; label: string; icon: LucideIcon }[] = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "Device", icon: Monitor },
];

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-accent font-display font-semibold text-accent-ink ${
        size === "sm" ? "h-9 w-9 text-sm" : "h-10 w-10 text-[15px]"
      }`}
    >
      {initials || "?"}
    </span>
  );
}

/**
 * The menu that opens from your name: account, settings, theme, help and sign out.
 * placement "up" is for the sidebar footer; "down" for the phone header.
 */
export function AccountMenu({ placement, children }: { placement: "up" | "down"; children: ReactNode }) {
  const { user, logout } = useAuth();
  const { mode, setMode } = useTheme();
  const nav = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Move focus into the menu when it opens, so keyboard users can go straight down the list.
  useEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open]);

  if (!user) return null;

  function go(path: string) {
    setOpen(false);
    nav(path);
  }

  function onMenuKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"],[role="menuitemradio"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next]?.focus();
  }

  const item =
    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-medium text-ink outline-none transition-colors hover:bg-sunken focus-visible:bg-sunken";

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="w-full rounded-panel"
      >
        {children}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            role="menu"
            aria-label="Account"
            onKeyDown={onMenuKey}
            initial={{ opacity: 0, scale: 0.96, y: placement === "up" ? 8 : -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: placement === "up" ? 6 : -6 }}
            transition={{ type: "spring", stiffness: 520, damping: 34 }}
            style={{ transformOrigin: placement === "up" ? "bottom left" : "top right" }}
            className={`absolute z-50 w-[288px] rounded-[18px] border border-line bg-surface p-2 shadow-[0_24px_48px_-16px_rgb(16_32_47/0.35)] ${
              placement === "up" ? "bottom-full left-0 mb-2" : "right-0 top-full mt-2"
            }`}
          >
            <div className="px-3 pb-2 pt-2">
              <p className="truncate text-[15px] font-semibold">{user.name}</p>
              <p className="truncate text-sm text-muted">{user.email}</p>
              {user.rollNumber && <p className="truncate text-sm text-muted">{user.rollNumber}</p>}
            </div>

            <button role="menuitem" className={item} onClick={() => go("/settings")}>
              <Settings className="h-5 w-5 text-muted" aria-hidden /> Settings
            </button>

            <div className="px-3 pb-1 pt-2.5">
              <p className="mb-2 text-sm font-medium text-muted">Appearance</p>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1" role="group" aria-label="Theme">
                {THEMES.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    role="menuitemradio"
                    aria-checked={mode === id}
                    onClick={() => setMode(id)}
                    className={`relative flex flex-col items-center gap-1 rounded-lg py-2 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      mode === id ? "text-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {mode === id && (
                      <motion.span layoutId="theme-chip" className="absolute inset-0 rounded-lg bg-surface shadow-sm ring-1 ring-line" transition={{ type: "spring", stiffness: 500, damping: 36 }} />
                    )}
                    <Icon className="relative h-4 w-4" aria-hidden />
                    <span className="relative">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {user.role === "ADMIN" && (
              <button role="menuitem" className={`${item} mt-1`} onClick={() => go("/admin")}>
                <ShieldCheck className="h-5 w-5 text-muted" aria-hidden /> Admin
              </button>
            )}
            <button
              role="menuitem"
              className={item}
              onClick={() => {
                setOpen(false);
                setHelpOpen(true);
              }}
            >
              <CircleHelp className="h-5 w-5 text-muted" aria-hidden /> Help
            </button>

            <div className="my-1.5 h-px bg-line" />
            <button
              role="menuitem"
              className={item}
              onClick={() => {
                setOpen(false);
                logout();
                toast("You're signed out.");
                nav("/login", { replace: true });
              }}
            >
              <LogOut className="h-5 w-5 text-muted" aria-hidden /> Log out
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}

function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const topics: { q: string; a: string }[] = [
    {
      q: "Where do the crowd numbers come from?",
      a: "Only from students checking in. Nothing is estimated, so the real crowd is usually bigger than the number shown.",
    },
    {
      q: "How do I check in?",
      a: "Tap I'm here on a place, or scan the QR code on its wall. You can be checked in to one place at a time.",
    },
    {
      q: "When does my check-in end?",
      a: "On its own after the place's time limit, or when you tap Leave. Old check-ins never count.",
    },
    {
      q: "Who can see that I checked in?",
      a: "Nobody sees names. Other students only see how many people are at each place.",
    },
    {
      q: "I lost something.",
      a: "Check Lost and found. If it isn't there, report it at the admin office and they'll post it.",
    },
    {
      q: "Why can't I see the shuttle?",
      a: "A bus only shows while its driver is sharing location from their phone.",
    },
  ];
  return (
    <Modal open={open} title="Help" onClose={onClose}>
      <dl className="flex flex-col gap-4">
        {topics.map((t) => (
          <div key={t.q}>
            <dt className="font-semibold">{t.q}</dt>
            <dd className="mt-1 leading-relaxed text-muted">{t.a}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
