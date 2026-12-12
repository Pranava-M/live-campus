import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Field, TextArea } from "../components/Field";
import { Modal } from "../components/Modal";
import { EmptyState, ErrorNotice, PageHeader } from "../components/PageHeader";
import { api, ApiError, errorMessage } from "../lib/api";
import { relativeTime } from "../lib/format";
import { useToast } from "../lib/toast";
import type { LostItem } from "../lib/types";

type Tab = "ALL" | "LOST" | "FOUND";

export default function LostFound() {
  const toast = useToast();
  const [items, setItems] = useState<LostItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("ALL");
  const [showResolved, setShowResolved] = useState(false);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(await api<LostItem[]>("/api/lost-items"));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(
    () =>
      (items ?? []).filter(
        (i) => (tab === "ALL" || i.kind === tab) && (showResolved || i.status === "OPEN"),
      ),
    [items, tab, showResolved],
  );

  async function resolve(i: LostItem) {
    try {
      await api(`/api/lost-items/${i.id}/resolve`, { method: "PATCH" });
      toast(i.kind === "LOST" ? "Marked as found. Glad it turned up." : "Marked as returned.");
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function remove(i: LostItem) {
    try {
      await api(`/api/lost-items/${i.id}`, { method: "DELETE" });
      toast("Post deleted.");
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <div>
      <PageHeader
        title="Lost and found"
        lead="Lost something or picked something up? Post it here so the right person sees it."
        action={
          <button className="btn-primary" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Post an item
          </button>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {(["ALL", "LOST", "FOUND"] as Tab[]).map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === t ? "bg-ink text-bg" : "bg-sunken text-muted hover:text-ink"}`}
          >
            {t === "ALL" ? "Everything" : t === "LOST" ? "Lost" : "Found"}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" />
          Show resolved
        </label>
      </div>

      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      {items === null && !error && <div className="h-40 animate-pulse rounded-tile bg-sunken" aria-busy="true" />}
      {items !== null && shown.length === 0 && (
        <EmptyState title="Nothing posted">
          {items.length === 0 ? "When someone posts a lost or found item it will show up here." : "No posts match these filters."}
        </EmptyState>
      )}

      <ul className="grid gap-4 md:grid-cols-2">
        <AnimatePresence initial={false}>
          {shown.map((i) => (
            <motion.li
              key={i.id}
              layout
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: i.status === "RESOLVED" ? 0.6 : 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="rounded-tile border border-line bg-surface p-5"
            >
              <div className="mb-3 flex items-center gap-2 text-sm">
                <span
                  className={`rounded-full px-3 py-1 font-semibold ${i.kind === "LOST" ? "bg-busy/15 text-busy" : "bg-low/15 text-low"}`}
                >
                  {i.kind === "LOST" ? "Lost" : "Found"}
                </span>
                {i.status === "RESOLVED" && <span className="rounded-full bg-sunken px-3 py-1 font-semibold text-muted">Resolved</span>}
                <span className="ml-auto text-muted">{relativeTime(i.createdAt)}</span>
              </div>
              <h3 className="text-xl font-semibold leading-snug">{i.title}</h3>
              {i.location && <p className="text-sm text-muted">Near {i.location}</p>}
              {i.description && <p className="mt-2 leading-relaxed">{i.description}</p>}
              {i.contactNote && (
                <p className="mt-3 rounded-panel bg-sunken px-3 py-2 text-sm">
                  <span className="font-semibold">How to reach {i.mine ? "you" : i.reporterName}:</span> {i.contactNote}
                </p>
              )}
              <p className="mt-3 text-sm text-muted">Posted by {i.mine ? "you" : i.reporterName}</p>
              {i.mine && (
                <div className="mt-4 flex gap-2">
                  {i.status === "OPEN" && (
                    <button className="btn-quiet !py-2" onClick={() => void resolve(i)}>
                      {i.kind === "LOST" ? "I found it" : "Returned to owner"}
                    </button>
                  )}
                  <button className="btn-quiet !py-2 text-danger" onClick={() => void remove(i)}>
                    Delete
                  </button>
                </div>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <PostItemModal open={open} onClose={() => setOpen(false)} onPosted={() => void load()} />
    </div>
  );
}

function PostItemModal({ open, onClose, onPosted }: { open: boolean; onClose: () => void; onPosted: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<"LOST" | "FOUND">("LOST");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [contactNote, setContactNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api("/api/lost-items", { method: "POST", body: { kind, title, location, description, contactNote } });
      toast("Posted. We'll keep it up until you resolve it.");
      setTitle("");
      setLocation("");
      setDescription("");
      setContactNote("");
      onPosted();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Post an item" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="What happened">
          {(["LOST", "FOUND"] as const).map((k) => (
            <button
              type="button"
              role="radio"
              aria-checked={kind === k}
              key={k}
              onClick={() => setKind(k)}
              className={`rounded-panel border px-4 py-3 text-left font-semibold ${kind === k ? "border-accent bg-accent/10 text-accent" : "border-line"}`}
            >
              {k === "LOST" ? "I lost something" : "I found something"}
            </button>
          ))}
        </div>
        <Field label="What is it?" required value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} placeholder="Black scientific calculator" />
        <Field label="Where?" value={location} onChange={(e) => setLocation(e.target.value)} error={errors.location} placeholder="Library, second floor" />
        <TextArea label="Details" value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} hint="Colour, brand, anything that proves it's yours." />
        <Field
          label="How should people reach you?"
          value={contactNote}
          onChange={(e) => setContactNote(e.target.value)}
          error={errors.contactNote}
          hint="Optional. Other students will see this, so share only what you're happy to."
        />
        <button className="btn-primary" disabled={busy || title.trim() === ""}>
          {busy ? "Posting…" : "Post"}
        </button>
      </form>
    </Modal>
  );
}
