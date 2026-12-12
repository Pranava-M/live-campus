import { motion } from "framer-motion";
import { CheckCircle2, Hash, Lock, LogIn, Mail, MailCheck, User as UserIcon, UserPlus, XCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AuthButton, AuthCard, FormError, IconField } from "../components/AuthCard";
import { api, ApiError, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import type { AuthResponse, OutboxEntry } from "../lib/types";
import { KeyRound } from "lucide-react";

const linkClass = "font-semibold text-accent underline-offset-4 hover:underline";

/** Development only: the newest link of this kind that was "emailed" to the account. */
async function devLink(account: string, page: "/verify" | "/reset-password"): Promise<string | undefined> {
  const list = await api<OutboxEntry[]>(`/api/dev/outbox?account=${encodeURIComponent(account)}`, { auth: false });
  const re = new RegExp(`https?://\\S+${page}\\?token=[\\w-]+`);
  for (const entry of list) {
    const m = entry.body.match(re);
    if (m) return m[0];
  }
  return undefined;
}

function useDevOutbox() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    api<{ outbox: boolean }>("/api/dev/enabled", { auth: false })
      .then((r) => setEnabled(r.outbox))
      .catch(() => setEnabled(false));
  }, []);
  return enabled;
}

export function Login() {
  const { login, user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const next = params.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) nav(safeNext, { replace: true });
  }, [user, nav, safeNext]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setUnverified(false);
    try {
      await login(username, password);
      nav(safeNext, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setUnverified(err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!username.includes("@")) {
      toast("Enter your email address above to get a new link.", "error");
      return;
    }
    try {
      await api("/api/auth/resend", { method: "POST", body: { email: username }, auth: false });
      nav("/check-email", { state: { email: username } });
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  return (
    <AuthCard
      title="Sign in"
      footer={
        <>
          New to Live Campus?{" "}
          <Link to="/register" className={linkClass}>
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        <FormError message={error} />
        {unverified && (
          <button type="button" className="btn-quiet self-start" onClick={resend}>
            Send a new verification link
          </button>
        )}
        <IconField
          label="Username"
          icon={UserIcon}
          autoComplete="username"
          autoCapitalize="characters"
          spellCheck={false}
          required
          placeholder="Roll number or email"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <IconField
          label="Password"
          icon={Lock}
          revealable
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Link to="/forgot-password" state={{ username }} className={`-mt-2 self-end text-[15px] ${linkClass}`}>
          Forgot password?
        </Link>
        <AuthButton busy={busy}>
          {!busy && <LogIn className="h-5 w-5" aria-hidden />}
          {busy ? "Signing in…" : "Sign In"}
        </AuthButton>
      </form>
    </AuthCard>
  );
}

export function Register() {
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await api("/api/auth/register", { method: "POST", body: { name, rollNumber, email, password }, auth: false });
      nav("/check-email", { state: { email } });
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else if (err instanceof ApiError && err.code === "ROLL_TAKEN") setErrors({ rollNumber: err.message });
      else if (err instanceof ApiError && err.code === "EMAIL_TAKEN") setErrors({ email: err.message });
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Create your account"
      lead="We'll email you a link to confirm it's you."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className={linkClass}>
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <FormError message={error} />
        <IconField label="Full name" icon={UserIcon} autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <IconField
          label="Roll number"
          icon={Hash}
          autoCapitalize="characters"
          spellCheck={false}
          required
          placeholder="CB.EN.U4ECE24016"
          value={rollNumber}
          onChange={(e) => setRollNumber(e.target.value.toUpperCase())}
          error={errors.rollNumber}
        />
        <IconField
          label="College email"
          icon={Mail}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <IconField
          label="Password"
          icon={Lock}
          revealable
          autoComplete="new-password"
          required
          minLength={8}
          hint="At least 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <AuthButton busy={busy}>
          {!busy && <UserPlus className="h-5 w-5" aria-hidden />}
          {busy ? "Creating account…" : "Create Account"}
        </AuthButton>
      </form>
    </AuthCard>
  );
}

export function CheckEmail() {
  const loc = useLocation();
  const nav = useNavigate();
  const toast = useToast();
  const email = (loc.state as { email?: string } | null)?.email ?? "";
  const [devMode, setDevMode] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    api<{ outbox: boolean }>("/api/dev/enabled", { auth: false })
      .then((r) => setDevMode(r.outbox))
      .catch(() => setDevMode(false));
  }, []);

  async function openDevLink() {
    setOpening(true);
    try {
      const link = await devLink(email, "/verify");
      if (!link) {
        toast("No email found for this address yet.", "error");
        return;
      }
      const u = new URL(link);
      nav(u.pathname + u.search);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setOpening(false);
    }
  }

  async function resend() {
    try {
      await api("/api/auth/resend", { method: "POST", body: { email }, auth: false });
      toast("If that account still needs verifying, a new link is on its way.");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <AuthCard
      title="Check your email"
      lead={email ? `We sent a verification link to ${email}. It works for 24 hours.` : "We sent you a verification link."}
      footer={
        <Link to="/login" className={linkClass}>
          Back to sign in
        </Link>
      }
    >
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mb-6 flex justify-center text-accent">
        <MailCheck className="h-16 w-16" aria-hidden />
      </motion.div>
      {devMode && email && (
        <div className="mb-4 rounded-2xl bg-sunken p-4">
          <p className="text-sm text-muted">
            Development mode: no mail server is connected, so the email can't be delivered. Open the link it would have contained instead.
          </p>
          <button className="btn-primary mt-3 w-full" onClick={openDevLink} disabled={opening}>
            Open verification link
          </button>
        </div>
      )}
      {email && (
        <button className="btn-quiet w-full" onClick={resend}>
          Send the link again
        </button>
      )}
    </AuthCard>
  );
}

export function Verify() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const { acceptSession } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const started = useRef(false);
  const [state, setState] = useState<"working" | "ok" | "failed">(token ? "working" : "failed");
  const [message, setMessage] = useState(token ? "" : "This link is missing its token. Open the link from your email again.");

  useEffect(() => {
    // The token can be used once, and React runs effects twice in development.
    if (!token || started.current) return;
    started.current = true;
    api<AuthResponse>("/api/auth/verify", { method: "POST", body: { token }, auth: false })
      .then((res) => {
        acceptSession(res);
        setState("ok");
        toast("Email verified. Welcome to Live Campus.");
        window.setTimeout(() => nav("/", { replace: true }), 1100);
      })
      .catch((e) => {
        setState("failed");
        setMessage(errorMessage(e));
      });
  }, [token, acceptSession, nav, toast]);

  return (
    <AuthCard title={state === "ok" ? "You're verified" : state === "failed" ? "That link didn't work" : "Verifying your email"}>
      <div className="flex flex-col items-center text-center">
        {state === "working" && (
          <p className="text-muted" role="status">
            One moment…
          </p>
        )}
        {state === "ok" && (
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-low">
            <CheckCircle2 className="h-16 w-16" aria-hidden />
          </motion.div>
        )}
        {state === "failed" && (
          <>
            <XCircle className="mb-4 h-12 w-12 text-danger" aria-hidden />
            <p className="mb-6 text-muted">{message}</p>
            <Link to="/login" className="btn-primary w-full">
              Sign in to get a new link
            </Link>
          </>
        )}
      </div>
    </AuthCard>
  );
}

export function ForgotPassword() {
  const loc = useLocation();
  const nav = useNavigate();
  const toast = useToast();
  const devMode = useDevOutbox();
  const [username, setUsername] = useState((loc.state as { username?: string } | null)?.username ?? "");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/forgot", { method: "POST", body: { username }, auth: false });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function openDevLink() {
    try {
      const link = await devLink(username, "/reset-password");
      if (!link) {
        toast("No reset email found for that account. Check the roll number or email.", "error");
        return;
      }
      const u = new URL(link);
      nav(u.pathname + u.search);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <AuthCard
      title={sent ? "Check your email" : "Reset your password"}
      lead={
        sent
          ? "If that account exists, we've emailed it a link to choose a new password. The link works for 1 hour."
          : "Enter your roll number or email and we'll send you a link to choose a new password."
      }
      footer={
        <Link to="/login" className={linkClass}>
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="flex flex-col gap-4">
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex justify-center text-accent">
            <MailCheck className="h-16 w-16" aria-hidden />
          </motion.div>
          {devMode && (
            <div className="rounded-2xl bg-sunken p-4">
              <p className="text-sm text-muted">
                Development mode: no mail server is connected, so the email can't be delivered. Open the link it would have contained instead.
              </p>
              <button className="btn-primary mt-3 w-full" onClick={() => void openDevLink()}>
                Open reset link
              </button>
            </div>
          )}
          <button className="btn-quiet w-full" onClick={() => setSent(false)}>
            Try a different account
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-5">
          <FormError message={error} />
          <IconField
            label="Username"
            icon={UserIcon}
            autoComplete="username"
            autoCapitalize="characters"
            spellCheck={false}
            required
            placeholder="Roll number or email"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <AuthButton busy={busy}>{busy ? "Sending…" : "Send reset link"}</AuthButton>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const { acceptSession } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(token ? null : "This link is missing its token. Open the link from your email again.");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setErrors({ confirm: "The two passwords don't match." });
      return;
    }
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      const res = await api<AuthResponse>("/api/auth/reset", { method: "POST", body: { token, password }, auth: false });
      acceptSession(res);
      toast("Password changed. You're signed in.");
      nav("/", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Choose a new password"
      footer={
        <Link to="/forgot-password" className={linkClass}>
          Need a new link?
        </Link>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <FormError message={error} />
        <IconField
          label="New password"
          icon={KeyRound}
          revealable
          autoComplete="new-password"
          required
          minLength={8}
          hint="At least 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <IconField
          label="Type it again"
          icon={Lock}
          revealable
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
        />
        <AuthButton busy={busy} disabled={!token}>
          {busy ? "Saving…" : "Save new password"}
        </AuthButton>
      </form>
    </AuthCard>
  );
}
