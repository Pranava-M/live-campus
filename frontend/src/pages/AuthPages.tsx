import { motion } from "framer-motion";
import { CheckCircle2, MailCheck, XCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Field } from "../components/Field";
import { api, ApiError, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import type { AuthResponse, OutboxEntry } from "../lib/types";

function AuthShell({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md pt-4 md:pt-12">
      <h1 className="text-4xl font-semibold leading-tight sm:text-5xl">{title}</h1>
      {lead && <p className="mt-3 text-[17px] leading-relaxed text-muted">{lead}</p>}
      <div className="mt-8">{children}</div>
    </div>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-panel border border-danger/40 bg-danger/10 px-4 py-3 text-sm">
      {message}
    </p>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const next = params.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setUnverified(false);
    try {
      await login(email, password);
      nav(safeNext, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setUnverified(err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    try {
      await api("/api/auth/resend", { method: "POST", body: { email }, auth: false });
      nav("/check-email", { state: { email } });
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  return (
    <AuthShell title="Welcome back" lead="Sign in to check in and post to lost and found.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FormError message={error} />
        {unverified && (
          <button type="button" className="btn-quiet self-start" onClick={resend}>
            Send a new verification link
          </button>
        )}
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button className="btn-primary mt-2" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="mt-6 text-muted">
        New here?{" "}
        <Link to="/register" className="font-semibold text-accent underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export function Register() {
  const nav = useNavigate();
  const [name, setName] = useState("");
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
      await api("/api/auth/register", { method: "POST", body: { name, email, password }, auth: false });
      nav("/check-email", { state: { email } });
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create your account" lead="Use your college email. We'll send a link to confirm it's yours.">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <FormError message={error} />
        <Field label="Your name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <Field
          label="College email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint="At least 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <button className="btn-primary mt-2" disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-muted">
        Already have an account?{" "}
        <Link to="/login" className="font-semibold text-accent underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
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
      const list = await api<OutboxEntry[]>(`/api/dev/outbox?email=${encodeURIComponent(email)}`, { auth: false });
      const link = list[0]?.body.match(/https?:\/\/\S+\/verify\?token=[\w-]+/)?.[0];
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
    <AuthShell title="Check your email" lead={email ? `We sent a verification link to ${email}. It works for 24 hours.` : "We sent you a verification link."}>
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mb-6 text-accent">
        <MailCheck className="h-14 w-14" aria-hidden />
      </motion.div>
      {devMode && email && (
        <div className="panel mb-5 p-4">
          <p className="text-sm text-muted">
            Development mode: no mail server is connected, so the email can't be delivered. Open the link it would have contained instead.
          </p>
          <button className="btn-primary mt-3" onClick={openDevLink} disabled={opening}>
            Open verification link
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        {email && (
          <button className="btn-quiet" onClick={resend}>
            Send the link again
          </button>
        )}
        <Link to="/login" className="btn-quiet">
          Back to sign in
        </Link>
      </div>
    </AuthShell>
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
    <AuthShell title={state === "ok" ? "You're verified" : state === "failed" ? "That link didn't work" : "Verifying your email"}>
      {state === "working" && <p className="text-muted" role="status">One moment…</p>}
      {state === "ok" && (
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-low">
          <CheckCircle2 className="h-16 w-16" aria-hidden />
        </motion.div>
      )}
      {state === "failed" && (
        <>
          <XCircle className="mb-4 h-12 w-12 text-danger" aria-hidden />
          <p className="mb-6 text-muted">{message}</p>
          <Link to="/login" className="btn-primary">
            Sign in to get a new link
          </Link>
        </>
      )}
    </AuthShell>
  );
}
