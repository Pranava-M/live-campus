import { QRCodeSVG } from "qrcode.react";
import { Pencil, Plus, Printer, QrCode, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Field, SelectField, TextArea } from "../components/Field";
import { Modal } from "../components/Modal";
import { EmptyState, ErrorNotice, PageHeader } from "../components/PageHeader";
import { api, ApiError, errorMessage } from "../lib/api";
import { eventDay, eventTime, TYPE_LABELS, toLocalInput } from "../lib/format";
import { useToast } from "../lib/toast";
import type { AdminPlace, CampusEvent, PlaceType } from "../lib/types";

type Tab = "places" | "events";

export default function Admin() {
  const [tab, setTab] = useState<Tab>("places");
  return (
    <div>
      <PageHeader title="Admin" lead="Set up the places students check in to, and post events." />
      <div className="mb-8 flex gap-2" role="group" aria-label="Admin sections">
        {(["places", "events"] as Tab[]).map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-full px-5 py-2 text-sm font-semibold ${tab === t ? "bg-ink text-bg" : "bg-sunken text-muted hover:text-ink"}`}
          >
            {t === "places" ? "Places" : "Events"}
          </button>
        ))}
      </div>
      {tab === "places" ? <PlacesAdmin /> : <EventsAdmin />}
    </div>
  );
}

/* ---------------- places ---------------- */

function PlacesAdmin() {
  const toast = useToast();
  const [places, setPlaces] = useState<AdminPlace[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminPlace | "new" | null>(null);
  const [qrFor, setQrFor] = useState<AdminPlace | null>(null);

  const load = useCallback(async () => {
    try {
      setPlaces(await api<AdminPlace[]>("/api/admin/places"));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(p: AdminPlace) {
    if (!window.confirm(`Delete ${p.name}? Its check-ins are removed too.`)) return;
    try {
      await api(`/api/admin/places/${p.id}`, { method: "DELETE" });
      toast(`${p.name} deleted.`);
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <div>
      <div className="mb-5 flex justify-end">
        <button className="btn-primary" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden /> Add a place
        </button>
      </div>
      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      {places !== null && places.length === 0 && (
        <EmptyState title="No places yet">
          Add the mess, canteen, library and study rooms. Each place gets its own QR code to print and stick on the wall.
        </EmptyState>
      )}
      <ul className="flex flex-col gap-3">
        {(places ?? []).map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-4 rounded-tile border border-line bg-surface p-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">
                {p.name}
                {!p.active && <span className="ml-2 rounded-full bg-sunken px-2.5 py-0.5 text-xs font-semibold text-muted">Hidden</span>}
              </p>
              <p className="text-sm text-muted">
                {TYPE_LABELS[p.type]}
                {p.location ? `, ${p.location}` : ""}
                {p.capacity ? `, ${p.capacity} seats` : ", no capacity set"}, check-ins last {p.ttlMinutes} min
              </p>
            </div>
            <div className="flex gap-2">
              <button className="btn-quiet !px-4 !py-2" onClick={() => setQrFor(p)}>
                <QrCode className="h-4 w-4" aria-hidden /> QR code
              </button>
              <button className="btn-quiet !px-3 !py-2" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                <Pencil className="h-4 w-4" aria-hidden />
              </button>
              <button className="btn-quiet !px-3 !py-2 text-danger" onClick={() => void remove(p)} aria-label={`Delete ${p.name}`}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <PlaceFormModal editing={editing} onClose={() => setEditing(null)} onSaved={() => void load()} />
      <QrModal place={qrFor} onClose={() => setQrFor(null)} onChanged={(p) => { setQrFor(p); void load(); }} />
    </div>
  );
}

function PlaceFormModal({ editing, onClose, onSaved }: { editing: AdminPlace | "new" | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const place = editing && editing !== "new" ? editing : null;
  const [name, setName] = useState("");
  const [type, setType] = useState<PlaceType>("MESS");
  const [location, setLocation] = useState("");
  const [capacity, setCapacity] = useState("");
  const [ttl, setTtl] = useState("");
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editing === null) return;
    setName(place?.name ?? "");
    setType(place?.type ?? "MESS");
    setLocation(place?.location ?? "");
    setCapacity(place?.capacity ? String(place.capacity) : "");
    setTtl(place ? String(place.ttlMinutes) : "");
    setActive(place?.active ?? true);
    setErrors({});
  }, [editing, place]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    const body = {
      name,
      type,
      location: location || null,
      capacity: capacity ? Number(capacity) : null,
      ttlMinutes: ttl ? Number(ttl) : null,
      active,
    };
    try {
      if (place) await api(`/api/admin/places/${place.id}`, { method: "PUT", body });
      else await api("/api/admin/places", { method: "POST", body });
      toast(place ? "Place saved." : "Place added.");
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={editing !== null} title={place ? `Edit ${place.name}` : "Add a place"} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Name" required value={name} onChange={(e) => setName(e.target.value)} error={errors.name} placeholder="Main mess" />
        <SelectField label="Type" value={type} onChange={(e) => setType(e.target.value as PlaceType)} error={errors.type}>
          {(Object.keys(TYPE_LABELS) as PlaceType[]).map((t) => (
            <option key={t} value={t}>
              {TYPE_LABELS[t]}
            </option>
          ))}
        </SelectField>
        <Field label="Where is it?" value={location} onChange={(e) => setLocation(e.target.value)} error={errors.location} placeholder="Block C, ground floor" />
        <div className="grid grid-cols-2 gap-4">
          <Field label="Seats" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} error={errors.capacity} hint="Leave empty if unknown." />
          <Field label="Check-in lasts (min)" type="number" min={5} max={480} value={ttl} onChange={(e) => setTtl(e.target.value)} error={errors.ttlMinutes} hint="Empty uses a sensible default." />
        </div>
        <label className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" />
          Show this place to students
        </label>
        <button className="btn-primary" disabled={busy || name.trim() === ""}>
          {busy ? "Saving…" : "Save place"}
        </button>
      </form>
    </Modal>
  );
}

const QR_BASE_KEY = "lc_qr_base";

function QrModal({ place, onClose, onChanged }: { place: AdminPlace | null; onClose: () => void; onChanged: (p: AdminPlace) => void }) {
  const toast = useToast();
  const [base, setBase] = useState(() => {
    try {
      return localStorage.getItem(QR_BASE_KEY) || window.location.origin;
    } catch {
      return window.location.origin;
    }
  });

  function updateBase(v: string) {
    setBase(v);
    try {
      localStorage.setItem(QR_BASE_KEY, v);
    } catch {
      /* ignore */
    }
  }

  async function regenerate() {
    if (!place) return;
    if (!window.confirm("Make a new QR code? Codes you've already printed will stop working.")) return;
    try {
      onChanged(await api<AdminPlace>(`/api/admin/places/${place.id}/regenerate-qr`, { method: "POST" }));
      toast("New QR code created. Print it and replace the old one.");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  const url = place ? `${base.replace(/\/$/, "")}/c/${place.qrCode}` : "";
  const isLocal = /localhost|127\.0\.0\.1/.test(base);

  return (
    <Modal open={place !== null} title={place ? `QR code for ${place.name}` : "QR code"} onClose={onClose}>
      {place && (
        <div className="flex flex-col gap-4">
          <div className="print-area mx-auto flex flex-col items-center gap-3 rounded-tile bg-white p-6 text-center text-[#10202F]">
            <QRCodeSVG value={url} size={220} marginSize={1} />
            <p className="font-display text-2xl font-semibold">{place.name}</p>
            <p className="text-sm">Scan to check in</p>
          </div>
          <Field
            label="App address in the QR code"
            value={base}
            onChange={(e) => updateBase(e.target.value)}
            hint={
              isLocal
                ? "This address only works on this computer. Use your network address (for example http://192.168.1.20:5173) or your deployed site so phones can open it."
                : "Students' phones open this address when they scan."
            }
          />
          <p className="break-all rounded-panel bg-sunken px-3 py-2 text-sm text-muted">{url}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden /> Print
            </button>
            <button className="btn-quiet" onClick={() => void regenerate()}>
              Make a new code
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ---------------- events ---------------- */

function EventsAdmin() {
  const toast = useToast();
  const [events, setEvents] = useState<CampusEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setEvents(await api<CampusEvent[]>("/api/events"));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(ev: CampusEvent) {
    try {
      await api(`/api/admin/events/${ev.id}`, { method: "DELETE" });
      toast("Event deleted.");
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <div>
      <div className="mb-5 flex justify-end">
        <button className="btn-primary" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden /> Add an event
        </button>
      </div>
      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      {events !== null && events.length === 0 && <EmptyState title="No upcoming events">Add the next fest, talk or club meeting.</EmptyState>}
      <ul className="flex flex-col gap-3">
        {(events ?? []).map((ev) => (
          <li key={ev.id} className="flex items-center gap-4 rounded-tile border border-line bg-surface p-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">{ev.title}</p>
              <p className="text-sm text-muted">
                {eventDay(ev.startsAt)} at {eventTime(ev.startsAt)}
                {ev.location ? `, ${ev.location}` : ""}
              </p>
            </div>
            <button className="btn-quiet !px-3 !py-2 text-danger" onClick={() => void remove(ev)} aria-label={`Delete ${ev.title}`}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <EventFormModal open={open} onClose={() => setOpen(false)} onSaved={() => void load()} />
    </div>
  );
}

function EventFormModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState(() => toLocalInput(new Date(Date.now() + 86400000)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api("/api/admin/events", {
        method: "POST",
        body: { title, location: location || null, description: description || null, startsAt: new Date(startsAt).toISOString() },
      });
      toast("Event added.");
      setTitle("");
      setLocation("");
      setDescription("");
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Add an event" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} />
        <Field label="Starts" type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} error={errors.startsAt} />
        <Field label="Where?" value={location} onChange={(e) => setLocation(e.target.value)} error={errors.location} />
        <TextArea label="Details" value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} />
        <button className="btn-primary" disabled={busy || title.trim() === "" || !startsAt}>
          {busy ? "Adding…" : "Add event"}
        </button>
      </form>
    </Modal>
  );
}
