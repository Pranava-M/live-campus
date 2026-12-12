import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, ErrorNotice, PageHeader } from "../components/PageHeader";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { eventDay, eventTime } from "../lib/format";
import type { CampusEvent } from "../lib/types";

export default function Events() {
  const { user } = useAuth();
  const [events, setEvents] = useState<CampusEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<CampusEvent[]>("/api/events")
      .then(setEvents)
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const groups = useMemo(() => {
    const map = new Map<string, CampusEvent[]>();
    for (const e of events ?? []) {
      const day = eventDay(e.startsAt);
      map.set(day, [...(map.get(day) ?? []), e]);
    }
    return [...map.entries()];
  }, [events]);

  return (
    <div>
      <PageHeader title="Events" lead="What's coming up on campus, soonest first." />
      {error && <ErrorNotice message={error} />}
      {events === null && !error && <div className="h-40 animate-pulse rounded-tile bg-sunken" aria-busy="true" />}
      {events !== null && events.length === 0 && (
        <EmptyState
          title="No events yet"
          action={
            user?.role === "ADMIN" ? (
              <Link to="/admin" className="btn-primary">
                Add an event
              </Link>
            ) : undefined
          }
        >
          {user?.role === "ADMIN" ? "Add the next fest, talk or club meeting." : "When an admin adds an event, it will show up here."}
        </EmptyState>
      )}
      <div className="flex flex-col gap-8">
        {groups.map(([day, list]) => (
          <section key={day} aria-label={day}>
            <h2 className="mb-3 text-xl font-semibold">{day}</h2>
            <ul className="flex flex-col gap-3">
              {list.map((e) => (
                <li key={e.id} className="flex gap-5 rounded-tile border border-line bg-surface p-5">
                  <p className="num w-20 shrink-0 text-2xl font-semibold leading-tight">{eventTime(e.startsAt)}</p>
                  <div className="min-w-0">
                    <h3 className="text-xl font-semibold leading-snug">{e.title}</h3>
                    {e.location && <p className="text-sm text-muted">{e.location}</p>}
                    {e.description && <p className="mt-2 leading-relaxed">{e.description}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
