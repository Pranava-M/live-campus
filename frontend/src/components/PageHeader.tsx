import type { ReactNode } from "react";

export function PageHeader({ title, lead, action }: { title: string; lead?: string; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-semibold leading-[1.05] sm:text-5xl">{title}</h1>
        {lead && <p className="mt-3 text-[17px] leading-relaxed text-muted">{lead}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-tile border border-dashed border-line px-6 py-14 text-center">
      <p className="font-display text-2xl font-semibold">{title}</p>
      {children && <p className="mx-auto mt-2 max-w-md text-muted">{children}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-danger/40 bg-danger/10 px-4 py-3 text-sm">
      <span>{message}</span>
      {onRetry && (
        <button className="btn-quiet !px-4 !py-1.5" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
