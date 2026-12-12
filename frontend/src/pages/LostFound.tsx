import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, MapPin, Pencil, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Field, TextArea } from "../components/Field";
import { Modal } from "../components/Modal";
import { EmptyState, ErrorNotice, PageHeader } from "../components/PageHeader";
import { api, ApiError, apiUpload, errorMessage, fileUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { relativeTime } from "../lib/format";
import { useToast } from "../lib/toast";
import type { LostItem } from "../lib/types";

type Tab = "ALL" | "LOST" | "FOUND";
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export default function LostFound() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const toast = useToast();
  const [items, setItems] = useState<LostItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("ALL");
  const [showResolved, setShowResolved] = useState(false);
  const [editing, setEditing] = useState<LostItem | "new" | null>(null);
  const [viewing, setViewing] = useState<LostItem | null>(null);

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
    () => (items ?? []).filter((i) => (tab === "ALL" || i.kind === tab) && (showResolved || i.status === "OPEN")),
    [items, tab, showResolved],
  );

  async function setStatus(i: LostItem, resolved: boolean) {
    try {
      await api(`/api/admin/lost-items/${i.id}/${resolved ? "resolve" : "reopen"}`, { method: "PATCH" });
      toast(resolved ? "Marked as returned." : "Back on the board.");
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function remove(i: LostItem) {
    if (!window.confirm(`Delete "${i.title}"? Its photo is deleted too.`)) return;
    try {
      await api(`/api/admin/lost-items/${i.id}`, { method: "DELETE" });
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
        lead={
          isAdmin
            ? "Post what's been handed in or reported missing. Students see it straight away."
            : "Things handed in to the admin office, and things people are looking for. Lost something? Report it at the admin office."
        }
        action={
          isAdmin ? (
            <button className="btn-primary" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" aria-hidden /> Post an item
            </button>
          ) : undefined
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {(["ALL", "FOUND", "LOST"] as Tab[]).map((t) => (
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
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
            className="h-4 w-4 accent-[rgb(var(--accent))]"
          />
          Show returned items
        </label>
      </div>

      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      {items === null && !error && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="h-72 animate-pulse rounded-tile bg-sunken" />
          ))}
        </ul>
      )}
      {items !== null && shown.length === 0 && (
        <EmptyState title="Nothing here">
          {items.length === 0
            ? isAdmin
              ? "Post the first item. A photo helps people recognise their things."
              : "Nothing has been handed in yet."
            : "No posts match these filters."}
        </EmptyState>
      )}

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AnimatePresence initial={false}>
          {shown.map((i) => (
            <motion.li
              key={i.id}
              layout
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: i.status === "RESOLVED" ? 0.6 : 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="flex flex-col overflow-hidden rounded-tile border border-line bg-surface"
            >
              {i.photoUrl ? (
                <button className="group relative block aspect-[4/3] overflow-hidden bg-sunken" onClick={() => setViewing(i)} aria-label={`See photo of ${i.title}`}>
                  <img
                    src={fileUrl(i.photoUrl)}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>
              ) : (
                <div className="grid aspect-[4/3] place-items-center bg-sunken text-muted" aria-hidden>
                  <ImagePlus className="h-8 w-8 opacity-50" />
                </div>
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="mb-2 flex items-center gap-2 text-sm">
                  <span className={`rounded-full px-3 py-1 font-semibold ${i.kind === "LOST" ? "bg-busy/15 text-busy" : "bg-low/15 text-low"}`}>
                    {i.kind === "LOST" ? "Lost" : "Found"}
                  </span>
                  {i.status === "RESOLVED" && <span className="rounded-full bg-sunken px-3 py-1 font-semibold text-muted">Returned</span>}
                  <span className="ml-auto text-muted">{relativeTime(i.createdAt)}</span>
                </div>
                <h3 className="text-xl font-semibold leading-snug">{i.title}</h3>
                {i.location && (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                    <MapPin className="h-4 w-4" aria-hidden /> {i.location}
                  </p>
                )}
                {i.description && <p className="mt-2 leading-relaxed">{i.description}</p>}
                {i.contactNote && <p className="mt-3 rounded-panel bg-sunken px-3 py-2 text-sm">{i.contactNote}</p>}
                {isAdmin && (
                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <button className="btn-quiet !px-4 !py-2" onClick={() => void setStatus(i, i.status === "OPEN")}>
                      {i.status === "OPEN" ? "Mark returned" : "Put back up"}
                    </button>
                    <button className="btn-quiet !px-3 !py-2" onClick={() => setEditing(i)} aria-label={`Edit ${i.title}`}>
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                    <button className="btn-quiet !px-3 !py-2 text-danger" onClick={() => void remove(i)} aria-label={`Delete ${i.title}`}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                )}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {isAdmin && <ItemModal editing={editing} onClose={() => setEditing(null)} onSaved={() => void load()} />}
      <Modal open={viewing !== null} title={viewing?.title ?? ""} onClose={() => setViewing(null)}>
        {viewing?.photoUrl && <img src={fileUrl(viewing.photoUrl)} alt={viewing.title} className="w-full rounded-panel" />}
      </Modal>
    </div>
  );
}

function ItemModal({ editing, onClose, onSaved }: { editing: LostItem | "new" | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const item = editing && editing !== "new" ? editing : null;
  const [kind, setKind] = useState<"LOST" | "FOUND">("FOUND");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [contactNote, setContactNote] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing === null) return;
    setKind(item?.kind ?? "FOUND");
    setTitle(item?.title ?? "");
    setLocation(item?.location ?? "");
    setDescription(item?.description ?? "");
    setContactNote(item?.contactNote ?? (item ? "" : "Collect from the admin office"));
    setPhoto(null);
    setRemovePhoto(false);
    setErrors({});
  }, [editing, item]);

  useEffect(() => {
    if (!photo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function pick(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) {
      setErrors((e) => ({ ...e, photo: "Choose a JPG, PNG or WebP image." }));
      return;
    }
    if (f.size > MAX_PHOTO_BYTES) {
      setErrors((e) => ({ ...e, photo: "That photo is too big. The limit is 5 MB." }));
      return;
    }
    setErrors(({ photo: _ignored, ...rest }) => rest);
    setPhoto(f);
    setRemovePhoto(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const body = { kind, title, location, description, contactNote };
      const saved = item
        ? await api<LostItem>(`/api/admin/lost-items/${item.id}`, { method: "PUT", body })
        : await api<LostItem>("/api/admin/lost-items", { method: "POST", body });
      if (photo) await apiUpload(`/api/admin/lost-items/${saved.id}/photo`, photo);
      else if (removePhoto && item?.photoUrl) await api(`/api/admin/lost-items/${saved.id}/photo`, { method: "DELETE" });
      toast(item ? "Post saved." : "Posted. Students can see it now.");
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast(errorMessage(err), "error");
      onSaved();
    } finally {
      setBusy(false);
    }
  }

  const currentPhoto = preview ?? (item?.photoUrl && !removePhoto ? fileUrl(item.photoUrl) : null);

  return (
    <Modal open={editing !== null} title={item ? "Edit post" : "Post an item"} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Kind of post">
          {(["FOUND", "LOST"] as const).map((k) => (
            <button
              type="button"
              role="radio"
              aria-checked={kind === k}
              key={k}
              onClick={() => setKind(k)}
              className={`rounded-panel border px-4 py-3 text-left font-semibold ${kind === k ? "border-accent bg-accent/10 text-accent" : "border-line"}`}
            >
              {k === "FOUND" ? "Handed in" : "Reported lost"}
            </button>
          ))}
        </div>

        <div>
          <p className="mb-1.5 text-sm font-semibold">Photo</p>
          {currentPhoto ? (
            <div className="relative overflow-hidden rounded-panel border border-line">
              <img src={currentPhoto} alt="" className="h-48 w-full object-cover" />
              <div className="absolute right-2 top-2 flex gap-2">
                <button type="button" className="btn-quiet !px-3 !py-1.5 shadow" onClick={() => fileInput.current?.click()}>
                  Change
                </button>
                <button
                  type="button"
                  className="btn-quiet !px-2.5 !py-1.5 shadow"
                  aria-label="Remove photo"
                  onClick={() => {
                    setPhoto(null);
                    setRemovePhoto(true);
                  }}
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                pick(e.dataTransfer.files[0]);
              }}
              className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-panel border-2 border-dashed border-line text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <ImagePlus className="h-8 w-8" aria-hidden />
              <span className="font-semibold">Add a photo</span>
              <span className="text-sm">JPG, PNG or WebP, up to 5 MB</span>
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {errors.photo && <p className="mt-1.5 text-sm text-danger">{errors.photo}</p>}
        </div>

        <Field label="What is it?" required value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} placeholder="Black scientific calculator" />
        <Field label="Where was it found or lost?" value={location} onChange={(e) => setLocation(e.target.value)} error={errors.location} placeholder="Library, second floor" />
        <TextArea label="Details" value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} hint="Colour, brand, anything that helps the owner recognise it." />
        <Field label="How to get it back" value={contactNote} onChange={(e) => setContactNote(e.target.value)} error={errors.contactNote} />
        <button className="btn-primary" disabled={busy || title.trim() === ""}>
          {busy ? "Saving…" : item ? "Save post" : "Post"}
        </button>
      </form>
    </Modal>
  );
}
