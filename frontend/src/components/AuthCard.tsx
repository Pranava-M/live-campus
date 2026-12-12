import { motion } from "framer-motion";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";

/** Full-screen sign-in layout: a centred card with the logo, title and form, and a credit line below. */
export function AuthCard({ title, lead, children, footer }: { title: string; lead?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg px-5 py-10">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="w-full max-w-[460px] rounded-[28px] border border-line bg-surface px-6 py-9 shadow-[0_2px_6px_rgb(16_32_47/0.04),0_18px_40px_-18px_rgb(16_32_47/0.18)] sm:px-11"
      >
        <Link to="/" className="mx-auto flex w-fit items-center gap-3 rounded-xl" aria-label="Live Campus home">
          <img src="/icon.svg" alt="" className="h-12 w-12" />
          <span className="font-display text-[26px] font-bold leading-none tracking-tight text-accent">Live Campus</span>
        </Link>
        <h1 className="mt-7 text-center text-[28px] font-semibold leading-tight">{title}</h1>
        {lead && <p className="mx-auto mt-2 max-w-sm text-center text-[15px] leading-relaxed text-muted">{lead}</p>}
        <div className="mt-7">{children}</div>
        {footer && <div className="mt-6 text-center text-[15px] text-muted">{footer}</div>}
      </motion.div>
      <p className="mt-6 text-[15px] text-muted">Developed by Pranava M</p>
    </div>
  );
}

interface IconFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon: LucideIcon;
  error?: string;
  hint?: string;
  /** Adds an eye button that shows or hides the value. */
  revealable?: boolean;
}

/** A tall, softly tinted input with an icon on the left, like a native sign-in form. */
export function IconField({ label, icon: Icon, error, hint, revealable, type, ...input }: IconFieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[16px] font-semibold">
        {label}
      </label>
      <div
        className={`group flex items-center gap-3 rounded-2xl border bg-accent/[0.07] px-4 transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15 ${
          error ? "border-danger" : "border-line"
        }`}
      >
        <Icon className="h-5 w-5 shrink-0 text-muted transition-colors group-focus-within:text-accent" aria-hidden />
        <input
          id={id}
          type={revealable ? (shown ? "text" : "password") : type}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          className="min-w-0 flex-1 bg-transparent py-3.5 text-[17px] text-ink placeholder:text-muted/60 focus:outline-none"
          {...input}
        />
        {revealable && (
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            className="-mr-1 rounded-full p-1.5 text-muted hover:text-ink"
            aria-label={shown ? "Hide password" : "Show password"}
            aria-pressed={shown}
          >
            {shown ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-err`} className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function AuthButton({ children, busy, disabled }: { children: ReactNode; busy?: boolean; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      className="mt-2 flex w-full items-center justify-center gap-2.5 rounded-2xl bg-accent px-5 py-4 text-[18px] font-semibold text-accent-ink shadow-[0_10px_24px_-12px_rgb(var(--accent)/0.9)] transition-[transform,opacity] hover:opacity-95 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />}
      {children}
    </button>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <motion.p
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      role="alert"
      className="rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-[15px]"
    >
      {message}
    </motion.p>
  );
}
