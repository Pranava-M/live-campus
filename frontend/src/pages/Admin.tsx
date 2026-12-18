import { QRCodeSVG } from "qrcode.react";
import { Cctv, Copy, KeyRound, Pencil, Plus, QrCode, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Field, SelectField, TextArea } from "../components/Field";
import { Modal } from "../components/Modal";
import { EmptyState, ErrorNotice, PageHeader } from "../components/PageHeader";
import { api, ApiError, errorMessage } from "../lib/api";
import { eventDay, eventTime, relativeTime, TYPE_LABELS, toLocalInput } from "../lib/format";
import { useToast } from "../lib/toast";
import type { AdminPlace, AdminShuttle, CameraKeyResponse, CampusEvent, PlaceType } from "../lib/types";

type Tab = "places" | "shuttles" | "events";
const TABS: { id: Tab; label: string }[] = [
  { id: "places", label: "Places" },
  { id: "shuttles", label: "Shuttles" },
  { id: "events", label: "Events" },
];

export default function Admin() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = TABS.some((t) => t.id === raw) ? (raw as Tab) : "places";
  return (
    <div>
      <PageHeader title="Admin" lead="Set up camera places, shuttles and events. Post lost and found items from the Lost and found page." />
      <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label="Admin sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            aria-pressed={tab === t.id}
            onClick={() => setParams({ tab: t.id }, { replace: true })}
            className={`rounded-full px-5 py-2 text-sm font-semibold ${tab === t.id ? "bg-ink text-bg" : "bg-sunken text-muted hover:text-ink"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "places" && <PlacesAdmin />}
      {tab === "shuttles" && <ShuttlesAdmin />}
      {tab === "events" && <EventsAdmin />}
    </div>
  );
}

/* ---------------- places ---------------- */

function PlacesAdmin() {
  const toast = useToast();
  const [places, setPlaces] = useState<AdminPlace[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminPlace | "new" | null>(null);
  const [newKey, setNewKey] = useState<CameraKeyResponse | null>(null);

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
    const t = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(t);
  }, [load]);

  async function remove(p: AdminPlace) {
    if (!window.confirm(`Delete ${p.name}? Its camera key stops working.`)) return;
    try {
      await api(`/api/admin/places/${p.id}`, { method: "DELETE" });
      toast(`${p.name} deleted.`);
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function regenerate(p: AdminPlace) {
    if (!window.confirm(`Make a new camera key for ${p.name}? The camera counter stops sending until you give it the new key.`)) return;
    try {
      setNewKey(await api<CameraKeyResponse>(`/api/admin/places/${p.id}/camera-key`, { method: "POST" }));
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <div>
      <CounterSetup />
      <div className="mb-5 flex justify-end">
        <button className="btn-primary" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden /> Add a place
        </button>
      </div>
      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      {places !== null && places.length === 0 && (
        <EmptyState title="No places yet">
          Places appear here by themselves when the camera counter starts with a camera in its settings file. You can also add one by hand and copy its camera key.
        </EmptyState>
      )}
      <ul className="flex flex-col gap-3">
        {(places ?? []).map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-4 rounded-tile border border-line bg-surface p-4">
            <span
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${p.live ? "bg-low/15 text-low" : "bg-sunken text-muted"}`}
              aria-hidden
            >
              <Cctv className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">
                {p.name}
                {!p.active && <span className="ml-2 rounded-full bg-sunken px-2.5 py-0.5 text-xs font-semibold text-muted">Hidden</span>}
              </p>
              <p className="text-sm text-muted">
                {TYPE_LABELS[p.type]}
                {p.location ? `, ${p.location}` : ""}
                {p.capacity ? `, ${p.capacity} seats` : ", no capacity set"}
              </p>
              <p className={`mt-0.5 text-sm font-semibold ${p.live ? "text-low" : "text-muted"}`}>
                {p.live && p.countAt
                  ? `Camera reporting: ${p.people} ${p.people === 1 ? "person" : "people"}, ${relativeTime(p.countAt)}`
                  : "Camera not reporting"}
              </p>
            </div>
            <div className="flex gap-2">
              <button className="btn-quiet !px-4 !py-2" onClick={() => void regenerate(p)}>
                <KeyRound className="h-4 w-4" aria-hidden /> New camera key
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

      <PlaceFormModal
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={() => void load()}
        onCreated={(res) => {
          setNewKey(res);
          void load();
        }}
      />
      <CameraKeyModal result={newKey} onClose={() => setNewKey(null)} />
    </div>
  );
}

/**
 * The camera counter uses this token to create its places by itself. On the computer that runs the backend the
 * counter reads it from backend/data, so this is only needed when the counter runs on another computer.
 */
function CounterSetup() {
  const toast = useToast();
  const [token, setToken] = useState<string | null>(null);
  const [shown, setShown] = useState(false);

  async function reveal() {
    try {
      setToken((await api<{ token: string }>("/api/admin/camera-agent-token")).token);
      setShown(true);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function copy() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      toast("Setup token copied.");
    } catch {
      toast("Couldn't copy. Select the token and copy it yourself.", "error");
    }
  }

  return (
    <section className="mb-8 rounded-tile border border-line bg-surface p-5" aria-labelledby="counter-setup">
      <h2 id="counter-setup" className="text-lg font-semibold">Connect CCTV cameras</h2>
      <p className="mt-1 max-w-prose text-sm text-muted">
        Put each camera's name and stream address in <code className="font-mono">camera-agent/cameras.json</code> and start the
        camera counter. Each camera shows up below as a place, with no keys to copy. If the counter runs on a different computer
        from this server, also give it the setup token as <code className="font-mono">"agent_token"</code>.
      </p>
      {shown && token ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 select-all break-all rounded-panel bg-sunken px-4 py-2.5 font-mono text-sm" aria-label="Camera setup token">
            {token}
          </p>
          <button className="btn-quiet !px-4 !py-2" onClick={() => void copy()}>
            <Copy className="h-4 w-4" aria-hidden /> Copy
          </button>
        </div>
      ) : (
        <button className="btn-quiet mt-4 !px-4 !py-2" onClick={() => void reveal()}>
          <KeyRound className="h-4 w-4" aria-hidden /> Show setup token
        </button>
      )}
    </section>
  );
}

function PlaceFormModal({
  editing,
  onClose,
  onSaved,
  onCreated,
}: {
  editing: AdminPlace | "new" | null;
  onClose: () => void;
  onSaved: () => void;
  onCreated: (res: CameraKeyResponse) => void;
}) {
  const toast = useToast();
  const place = editing && editing !== "new" ? editing : null;
  const [name, setName] = useState("");
  const [type, setType] = useState<PlaceType>("MESS");
  const [location, setLocation] = useState("");
  const [capacity, setCapacity] = useState("");
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editing === null) return;
    setName(place?.name ?? "");
    setType(place?.type ?? "MESS");
    setLocation(place?.location ?? "");
    setCapacity(place?.capacity ? String(place.capacity) : "");
    setActive(place?.active ?? true);
    setErrors({});
  }, [editing, place]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    const body = { name, type, location: location || null, capacity: capacity ? Number(capacity) : null, active };
    try {
      if (place) {
        await api(`/api/admin/places/${place.id}`, { method: "PUT", body });
        toast("Place saved.");
        onSaved();
      } else {
        onCreated(await api<CameraKeyResponse>("/api/admin/places", { method: "POST", body }));
      }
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
        <Field
          label="Seats"
          type="number"
          min={1}
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          error={errors.capacity}
          hint="Used to show how full it is. Leave empty to show just the number of people."
        />
        <label className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" />
          Show this place to students
        </label>
        <button className="btn-primary" disabled={busy || name.trim() === ""}>
          {busy ? "Saving…" : place ? "Save place" : "Add place and get camera key"}
        </button>
      </form>
    </Modal>
  );
}

/** Shows a camera key once. It can't be shown again, only replaced. */
function CameraKeyModal({ result, onClose }: { result: CameraKeyResponse | null; onClose: () => void }) {
  const toast = useToast();
  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.cameraKey);
      toast("Camera key copied.");
    } catch {
      toast("Couldn't copy. Select the key and copy it by hand.", "error");
    }
  }
  return (
    <Modal open={result !== null} title={result ? `Camera key for ${result.place.name}` : "Camera key"} onClose={onClose}>
      {result && (
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            Put this key in the camera counter's settings file, next to this place's CCTV stream. It's shown only now. If you lose it, make a new one.
          </p>
          <p className="select-all break-all rounded-panel bg-sunken px-4 py-3 font-mono text-[15px]" aria-label="Camera key">
            {result.cameraKey}
          </p>
          <button className="btn-primary self-start" onClick={() => void copy()}>
            <Copy className="h-4 w-4" aria-hidden /> Copy key
          </button>
          <p className="text-sm text-muted">Treat it like a password: anyone with it can change this place's count.</p>
        </div>
      )}
    </Modal>
  );
}

const QR_BASE_KEY = "lc_qr_base";

/* ---------------- shuttles ---------------- */

function ShuttlesAdmin() {
  const toast = useToast();
  const [shuttles, setShuttles] = useState<AdminShuttle[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminShuttle | "new" | null>(null);
  const [linkFor, setLinkFor] = useState<AdminShuttle | null>(null);

  const load = useCallback(async () => {
    try {
      setShuttles(await api<AdminShuttle[]>("/api/admin/shuttles"));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(s: AdminShuttle) {
    if (!window.confirm(`Delete ${s.name}? Its driver link stops working.`)) return;
    try {
      await api(`/api/admin/shuttles/${s.id}`, { method: "DELETE" });
      toast(`${s.name} deleted.`);
      await load();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <div>
      <div className="mb-5 flex justify-end">
        <button className="btn-primary" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden /> Add a shuttle
        </button>
      </div>
      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      {shuttles !== null && shuttles.length === 0 && (
        <EmptyState title="No shuttles yet">
          Add each bus. You'll get a driver link to send the driver: while it's open on their phone, students see the bus on the map.
        </EmptyState>
      )}
      <ul className="flex flex-col gap-3">
        {(shuttles ?? []).map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-4 rounded-tile border border-line bg-surface p-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">{s.name}</p>
              <p className="text-sm text-muted">
                {s.route ? `${s.route}. ` : ""}
                {s.live && s.positionAt ? `Sharing now, updated ${relativeTime(s.positionAt)}` : "Not sharing location"}
              </p>
            </div>
            <div className="flex gap-2">
              <button className="btn-quiet !px-4 !py-2" onClick={() => setLinkFor(s)}>
                <QrCode className="h-4 w-4" aria-hidden /> Driver link
              </button>
              <button className="btn-quiet !px-3 !py-2" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}>
                <Pencil className="h-4 w-4" aria-hidden />
              </button>
              <button className="btn-quiet !px-3 !py-2 text-danger" onClick={() => void remove(s)} aria-label={`Delete ${s.name}`}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ShuttleFormModal editing={editing} onClose={() => setEditing(null)} onSaved={() => void load()} />
      <DriverLinkModal shuttle={linkFor} onClose={() => setLinkFor(null)} onChanged={(s) => { setLinkFor(s); void load(); }} />
    </div>
  );
}

function ShuttleFormModal({ editing, onClose, onSaved }: { editing: AdminShuttle | "new" | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const shuttle = editing && editing !== "new" ? editing : null;
  const [name, setName] = useState("");
  const [route, setRoute] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editing === null) return;
    setName(shuttle?.name ?? "");
    setRoute(shuttle?.route ?? "");
    setErrors({});
  }, [editing, shuttle]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      if (shuttle) await api(`/api/admin/shuttles/${shuttle.id}`, { method: "PUT", body: { name, route } });
      else await api("/api/admin/shuttles", { method: "POST", body: { name, route } });
      toast(shuttle ? "Shuttle saved." : "Shuttle added. Open its driver link to share it.");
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
    <Modal open={editing !== null} title={shuttle ? `Edit ${shuttle.name}` : "Add a shuttle"} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Name" required value={name} onChange={(e) => setName(e.target.value)} error={errors.name} placeholder="Bus 1" />
        <TextArea label="Route" value={route} onChange={(e) => setRoute(e.target.value)} error={errors.route} hint="The stops, in order. Students see this." />
        <button className="btn-primary" disabled={busy || name.trim() === ""}>
          {busy ? "Saving…" : "Save shuttle"}
        </button>
      </form>
    </Modal>
  );
}

function DriverLinkModal({ shuttle, onClose, onChanged }: { shuttle: AdminShuttle | null; onClose: () => void; onChanged: (s: AdminShuttle) => void }) {
  const toast = useToast();
  const [base, setBase] = useState(() => {
    try {
      return localStorage.getItem(QR_BASE_KEY) || window.location.origin;
    } catch {
      return window.location.origin;
    }
  });
  const url = shuttle ? `${base.replace(/\/$/, "")}/drive/${shuttle.driveToken}` : "";
  const secure = base.startsWith("https://") || /\/\/(localhost|127\.0\.0\.1)/.test(base);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast("Driver link copied.");
    } catch {
      toast("Couldn't copy. Select the link and copy it by hand.", "error");
    }
  }

  async function newLink() {
    if (!shuttle) return;
    if (!window.confirm("Make a new driver link? The old one stops working straight away.")) return;
    try {
      onChanged(await api<AdminShuttle>(`/api/admin/shuttles/${shuttle.id}/new-link`, { method: "POST" }));
      toast("New driver link created. Send it to the driver.");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <Modal open={shuttle !== null} title={shuttle ? `Driver link for ${shuttle.name}` : "Driver link"} onClose={onClose}>
      {shuttle && (
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            The driver opens this on their phone and taps Start. Anyone with the link can move this bus on the map, so only give it to the driver.
          </p>
          <div className="mx-auto rounded-tile bg-white p-5">
            <QRCodeSVG value={url} size={190} marginSize={1} />
          </div>
          <Field
            label="App address"
            value={base}
            onChange={(e) => {
              setBase(e.target.value);
              try {
                localStorage.setItem(QR_BASE_KEY, e.target.value);
              } catch {
                /* ignore */
              }
            }}
            hint={secure ? "Phones open this address." : "Phones only share location on an https address, so use your deployed site here."}
          />
          <p className="break-all rounded-panel bg-sunken px-3 py-2 text-sm text-muted">{url}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => void copy()}>
              <Copy className="h-4 w-4" aria-hidden /> Copy link
            </button>
            <button className="btn-quiet" onClick={() => void newLink()}>
              Make a new link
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
