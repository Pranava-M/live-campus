import { motion } from "framer-motion";
import { BadgeCheck, Monitor, Moon, Sun } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Field, SelectField } from "../components/Field";
import { Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { api, ApiError, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useTheme, type ThemeMode } from "../lib/theme";
import { useToast } from "../lib/toast";
import type { User } from "../lib/types";

const TABS = [
  { id: "profile", label: "Profile" },
  { id: "appearance", label: "Appearance" },
  { id: "account", label: "Account" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : "profile";

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" />
      <div role="tablist" aria-label="Settings sections" className="mb-8 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setParams({ tab: t.id }, { replace: true })}
            className={`relative px-4 py-3 text-[15px] font-semibold ${tab === t.id ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            {t.label}
            {tab === t.id && (
              <motion.span layoutId="settings-tab" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" />
            )}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "profile" && <ProfileTab />}
        {tab === "appearance" && <AppearanceTab />}
        {tab === "account" && <AccountTab />}
      </div>
    </div>
  );
}

function ProfileTab() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name ?? "");
  const [department, setDepartment] = useState(user?.department ?? "");
  const [year, setYear] = useState(user?.yearOfStudy ? String(user.yearOfStudy) : "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const u = await api<User>("/api/me", {
        method: "PUT",
        body: { name, department, yearOfStudy: year ? Number(year) : null },
      });
      updateUser(u);
      toast("Profile saved.");
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="flex max-w-md flex-col gap-4" noValidate>
      <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required />
      <div>
        <p className="mb-1.5 text-sm font-semibold">Email</p>
        <p className="field flex items-center justify-between !bg-sunken">
          <span className="truncate">{user.email}</span>
          {user.emailVerified && (
            <span className="ml-3 flex shrink-0 items-center gap-1 text-sm font-semibold text-low">
              <BadgeCheck className="h-4 w-4" aria-hidden /> Verified
            </span>
          )}
        </p>
      </div>
      {user.rollNumber && (
        <div>
          <p className="mb-1.5 text-sm font-semibold">Roll number</p>
          <p className="field !bg-sunken">{user.rollNumber}</p>
        </div>
      )}
      <Field label="Department" value={department} onChange={(e) => setDepartment(e.target.value)} error={errors.department} placeholder="Computer Science" />
      <SelectField label="Year of study" value={year} onChange={(e) => setYear(e.target.value)} error={errors.yearOfStudy}>
        <option value="">Prefer not to say</option>
        {[1, 2, 3, 4, 5, 6].map((y) => (
          <option key={y} value={y}>
            Year {y}
          </option>
        ))}
      </SelectField>
      <button className="btn-primary self-start" disabled={busy}>
        {busy ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}

const THEME_OPTIONS: { id: ThemeMode; label: string; hint: string; icon: typeof Sun }[] = [
  { id: "light", label: "Light", hint: "Bright and clear", icon: Sun },
  { id: "dark", label: "Dark", hint: "Easier on the eyes at night", icon: Moon },
  { id: "system", label: "Match my device", hint: "Switches with your system setting", icon: Monitor },
];

function AppearanceTab() {
  const { mode, setMode } = useTheme();
  return (
    <div>
      <h2 className="text-2xl font-semibold">Theme</h2>
      <p className="mb-5 mt-1 text-muted">Pick how Live Campus looks. It applies instantly and is remembered on this device.</p>
      <div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-3">
        {THEME_OPTIONS.map(({ id, label, hint, icon: Icon }) => {
          const selected = mode === id;
          return (
            <button
              key={id}
              role="radio"
              aria-checked={selected}
              onClick={() => setMode(id)}
              className={`relative overflow-hidden rounded-tile border p-4 text-left transition-colors ${
                selected ? "border-accent ring-2 ring-accent/25" : "border-line hover:border-muted"
              }`}
            >
              <ThemePreview mode={id} />
              <span className="mt-3 flex items-center gap-2 font-semibold">
                <Icon className="h-4 w-4" aria-hidden /> {label}
              </span>
              <span className="text-sm text-muted">{hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A tiny scene in each theme's own colours: sidebar, a gauge and two lines of text. */
function ThemePreview({ mode }: { mode: ThemeMode }) {
  const pane = (dark: boolean) => (
    <div className={`${dark ? "dark" : ""} flex h-full flex-1`} style={{ background: "rgb(var(--bg))" }}>
      <div className="w-1/4 border-r" style={{ borderColor: "rgb(var(--line))" }} />
      <div className="flex flex-1 items-end gap-2 p-2">
        <div className="relative h-full w-4 overflow-hidden rounded-full" style={{ background: "rgb(var(--sunken))" }}>
          <div className="absolute inset-x-0 bottom-0 h-3/5" style={{ background: "rgb(var(--lvl-low))" }} />
        </div>
        <div className="flex flex-1 flex-col gap-1.5 pb-1">
          <div className="h-1.5 w-3/4 rounded-full" style={{ background: "rgb(var(--ink))" }} />
          <div className="h-1.5 w-1/2 rounded-full" style={{ background: "rgb(var(--muted))" }} />
        </div>
      </div>
    </div>
  );
  return (
    <div className="flex h-20 overflow-hidden rounded-panel border border-line" aria-hidden>
      {mode === "system" ? (
        <>
          {pane(false)}
          {pane(true)}
        </>
      ) : (
        pane(mode === "dark")
      )}
    </div>
  );
}

function AccountTab() {
  const { logout } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api("/api/me/password", { method: "POST", body: { currentPassword: current, newPassword: next } });
      setCurrent("");
      setNext("");
      toast("Password updated.");
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else if (err instanceof ApiError && err.code === "BAD_PASSWORD") setErrors({ currentPassword: err.message });
      else toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex max-w-md flex-col gap-10">
      <form onSubmit={changePassword} className="flex flex-col gap-4" noValidate>
        <h2 className="text-2xl font-semibold">Change password</h2>
        <Field label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.currentPassword} />
        <Field label="New password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." value={next} onChange={(e) => setNext(e.target.value)} error={errors.newPassword} />
        <button className="btn-primary self-start" disabled={busy || !current || next.length < 8}>
          Update password
        </button>
      </form>

      <section>
        <h2 className="text-2xl font-semibold">Sign out</h2>
        <p className="mb-4 mt-1 text-muted">You'll need your password to sign back in.</p>
        <button
          className="btn-quiet"
          onClick={() => {
            logout();
            nav("/", { replace: true });
          }}
        >
          Sign out
        </button>
      </section>

      <section className="rounded-tile border border-danger/40 p-5">
        <h2 className="text-2xl font-semibold">Delete account</h2>
        <p className="mb-4 mt-1 text-muted">
          This removes your profile, your check-ins and your lost and found posts. It can't be undone.
        </p>
        <button className="btn-danger" onClick={() => setConfirmOpen(true)}>
          Delete my account
        </button>
      </section>

      <DeleteModal open={confirmOpen} onClose={() => setConfirmOpen(false)} />
    </div>
  );
}

function DeleteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { logout } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function confirm(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api("/api/me", { method: "DELETE", body: { password } });
      logout();
      toast("Your account has been deleted.");
      nav("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Delete your account?" onClose={onClose}>
      <form onSubmit={confirm} className="flex flex-col gap-4">
        <p className="text-muted">Enter your password to confirm. This can't be undone.</p>
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={error} />
        <div className="flex gap-2">
          <button type="button" className="btn-quiet" onClick={onClose}>
            Keep my account
          </button>
          <button className="btn-danger" disabled={busy || !password}>
            Delete account
          </button>
        </div>
      </form>
    </Modal>
  );
}
