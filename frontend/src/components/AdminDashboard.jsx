import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  CircleAlert,
  Clock3,
  Layers3,
  Plus,
  RefreshCw,
  Ticket,
  Trash2,
  UsersRound,
} from "lucide-react";
import { apiRequest, getApiErrorMessage } from "../api";
import { formatCurrency, formatDateTime } from "../formatters";
import EventForm from "./EventForm";
import useCurrentTime from "../useCurrentTime";
import ReviewModerationPanel from "./ReviewModerationPanel";
import AdminUsersPanel from "./AdminUsersPanel";
import AdminBookingsPanel from "./AdminBookingsPanel";

function StatCard({ label, value, icon: Icon, detail }) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_30px_-28px_rgba(30,27,75,0.14)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-slate-400">{label}</p>
          <p className="mt-2 text-3xl font-black tracking-[-0.06em] text-[#171738]">
            {value}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-400">{detail}</p>
        </div>
        <span className="grid size-10 place-items-center rounded-xl bg-[#eef2ff] text-[#6366f1]">
          <Icon size={19} />
        </span>
      </div>
    </article>
  );
}

function AddSeats({ event, onAdd, busy }) {
  const [seats, setSeats] = useState("");
  const [ticketTypeId, setTicketTypeId] = useState(
    event.ticketTypes?.length === 1 ? event.ticketTypes[0].id : "",
  );

  function submit(eventSubmit) {
    eventSubmit.preventDefault();
    onAdd({
      seats: Number(seats),
      ...(ticketTypeId ? { ticketTypeId } : {}),
    });
  }

  return (
    <form className="grid gap-3 sm:grid-cols-[1fr_150px_auto]" onSubmit={submit}>
      {event.ticketTypes?.length > 1 ? (
        <select
          className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#6366f1]"
          onChange={(change) => setTicketTypeId(change.target.value)}
          required
          value={ticketTypeId}
        >
          <option value="">Select ticket type</option>
          {event.ticketTypes.map((ticket) => (
            <option key={ticket.id} value={ticket.id}>
              {ticket.name}
            </option>
          ))}
        </select>
      ) : (
        <p className="self-center text-xs font-semibold text-slate-500">
          Add seats to {event.ticketTypes?.[0]?.name || "ticket type"}
        </p>
      )}
      <input
        className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#6366f1]"
        min="1"
        onChange={(change) => setSeats(change.target.value)}
        placeholder="Number of seats"
        required
        type="number"
        value={seats}
      />
      <button
        className="rounded-xl bg-[#171738] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[#3836a8] disabled:opacity-50"
        disabled={busy}
        type="submit"
      >
        {busy ? "Adding..." : "Add seats"}
      </button>
    </form>
  );
}

function EventRow({
  event,
  now,
  onEdit,
  onStatus,
  onDelete,
  onAddSeats,
  busy,
  canManage,
}) {
  const reduceMotion = useReducedMotion();
  const sold = event.sold ?? 0;
  const canComplete =
    now > 0 &&
    event.status === "published" &&
    new Date(event.endsAt).getTime() <= now;
  const canAddSeats =
    now > 0 &&
    ["draft", "published"].includes(event.status) &&
    new Date(event.startsAt).getTime() > now;

  return (
    <motion.article
      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_30px_-28px_rgba(30,27,75,0.14)] sm:p-6"
      initial={reduceMotion ? undefined : { opacity: 0, y: 12 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      viewport={{ once: true, amount: 0.2 }}
      whileHover={reduceMotion ? undefined : { y: -3 }}
      whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
    >
      <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-center">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#eef2ff] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-[#6366f1]">
              {event.category}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
                event.status === "published"
                  ? "bg-emerald-50 text-emerald-700"
                  : event.status === "cancelled"
                    ? "bg-rose-50 text-rose-600"
                    : event.status === "completed"
                      ? "bg-slate-100 text-slate-500"
                      : "bg-amber-50 text-amber-700"
              }`}
            >
              {event.status}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              {event.eventCode}
            </span>
          </div>
          <h3 className="truncate text-lg font-black tracking-tight text-slate-900">
            {event.title}
          </h3>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={14} className="text-[#818cf8]" />
              {formatDateTime(event.startsAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 size={14} className="text-[#818cf8]" />
              {event.venue?.name}
              {event.venue?.city ? ` · ${event.venue.city}` : ""}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#f1f5f9] p-3 xl:min-w-64">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Tickets
            </p>
            <p className="mt-1 text-sm font-black text-slate-800">
              {sold} <span className="font-semibold text-slate-400">/ {event.capacity}</span>
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Available
            </p>
            <p className="mt-1 text-sm font-black text-[#4f46e5]">
              {event.availableCapacity}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              From
            </p>
            <p className="mt-1 text-sm font-black text-slate-800">
              {formatCurrency(
                Math.min(...(event.ticketTypes || []).map((ticket) => ticket.price)),
                event.currency,
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 xl:justify-end">
          {canManage && ["draft", "published"].includes(event.status) && (
            <button
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-black text-slate-600 transition hover:border-[#6366f1] hover:text-[#4f46e5]"
              disabled={busy}
              onClick={() => onEdit(event)}
              type="button"
            >
              Edit
            </button>
          )}
          {canManage && event.status === "draft" && (
            <button
              className="rounded-xl bg-[#fbbf24] px-3.5 py-2.5 text-xs font-black text-[#183b32] transition hover:bg-[#f59e0b]"
              disabled={busy}
              onClick={() => onStatus(event, "published")}
              type="button"
            >
              Publish
            </button>
          )}
          {canManage && ["draft", "published"].includes(event.status) && (
            <button
              className="rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-xs font-black text-rose-600 transition hover:bg-rose-50"
              disabled={busy}
              onClick={() => onStatus(event, "cancelled")}
              type="button"
            >
              Cancel event
            </button>
          )}
          {canManage && event.status === "published" && (
            <button
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-black text-slate-600 transition hover:border-[#6366f1] hover:text-[#4f46e5] disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!canComplete || busy}
              onClick={() => onStatus(event, "completed")}
              title={canComplete ? "Mark as completed" : "Available after the event ends"}
              type="button"
            >
              Complete
            </button>
          )}
          {canManage && <button
            aria-label={`Delete ${event.title}`}
            className="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={sold > 0 || busy}
            onClick={() => onDelete(event)}
            title={sold > 0 ? "Events with sold tickets cannot be deleted" : "Delete event"}
            type="button"
          >
            <Trash2 size={15} />
          </button>}
        </div>
      </div>

      {canManage && canAddSeats && (
        <details className="group mt-5 border-t border-slate-100 pt-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-black text-[#6366f1] hover:text-[#171738]">
            <Plus size={14} />
            Add more seats
            <ArrowDownRight className="ml-auto transition group-open:rotate-[-45deg]" size={15} />
          </summary>
          <div className="mt-4 rounded-xl bg-[#f1f5f9] p-4">
            <AddSeats
              busy={busy}
              event={event}
              onAdd={(body) => onAddSeats(event, body)}
            />
          </div>
        </details>
      )}
    </motion.article>
  );
}

export default function AdminDashboard({
  token,
  user,
  onNotice,
  onSessionExpired,
}) {
  const now = useCurrentTime();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyEventId, setBusyEventId] = useState("");
  const [error, setError] = useState("");
  const [formEvent, setFormEvent] = useState(undefined);
  const [section, setSection] = useState("events");
  const canManageEvents = user?.role === "admin";
  const canManageReviews = user?.role === "admin";

  const fetchEvents = useCallback(async () => {
    const data = await apiRequest(
      "/admin/events?limit=100&sortBy=createdAt&sortOrder=desc",
      { token },
    );
    return data.events;
  }, [token]);

  useEffect(() => {
    let active = true;
    fetchEvents()
      .then((eventList) => {
        if (active) setEvents(eventList);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.status === 401) onSessionExpired();
        setError(getApiErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchEvents, onSessionExpired]);

  async function reloadEvents() {
    setLoading(true);
    setError("");
    try {
      setEvents(await fetchEvents());
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function submitEvent(body) {
    setSaving(true);
    setError("");
    try {
      const isEditing = Boolean(formEvent);
      await apiRequest(
        isEditing ? `/events/${formEvent.id}` : "/events",
        {
          method: isEditing ? "PUT" : "POST",
          token,
          body,
        },
      );
      setFormEvent(undefined);
      onNotice(isEditing ? "Event changes saved." : "Draft event created.");
      await reloadEvents();
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(event, status) {
    setBusyEventId(event.id);
    setError("");
    try {
      await apiRequest(`/events/${event.id}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      onNotice(`Event ${status}.`);
      await reloadEvents();
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusyEventId("");
    }
  }

  async function addSeats(event, body) {
    setBusyEventId(event.id);
    setError("");
    try {
      await apiRequest(`/events/${event.id}/add-seats`, {
        method: "POST",
        token,
        body,
      });
      onNotice("Event capacity updated.");
      await reloadEvents();
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusyEventId("");
    }
  }

  async function deleteEvent(event) {
    if (!window.confirm(`Delete "${event.title}"? This cannot be undone.`)) return;
    setBusyEventId(event.id);
    setError("");
    try {
      await apiRequest(`/events/${event.id}`, {
        method: "DELETE",
        token,
      });
      onNotice("Event deleted.");
      await reloadEvents();
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusyEventId("");
    }
  }

  if (formEvent !== undefined) {
    return (
      <main className="mx-auto w-full max-w-5xl px-5 pb-20 pt-9 sm:px-8 sm:pt-12">
        {error && (
          <div
            className="mb-5 flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
            role="alert"
          >
            <CircleAlert size={17} />
            {error}
          </div>
        )}
        <EventForm
          busy={saving}
          event={formEvent || null}
          onCancel={() => {
            setFormEvent(undefined);
            setError("");
          }}
          onSubmit={submitEvent}
        />
      </main>
    );
  }

  if (section === "reviews" && canManageReviews) {
    return (
      <main className="mx-auto w-full max-w-7xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#7c3aed]">
              Attendee feedback
            </p>
            <h1 className="text-4xl font-black tracking-[-0.06em] text-[#171738]">
              Review moderation
            </h1>
          </div>
          <button
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600"
            onClick={() => setSection("events")}
            type="button"
          >
            Back to events
          </button>
        </div>
        <ReviewModerationPanel
          onNotice={onNotice}
          onSessionExpired={onSessionExpired}
          token={token}
        />
      </main>
    );
  }

  if (section === "users" && canManageEvents) {
    return (
      <AdminUsersPanel
        onBack={() => setSection("events")}
        onNotice={onNotice}
        onSessionExpired={onSessionExpired}
        token={token}
      />
    );
  }

  if (section === "bookings" && canManageEvents) {
    return (
      <AdminBookingsPanel
        onBack={() => setSection("events")}
        onNotice={onNotice}
        onSessionExpired={onSessionExpired}
        token={token}
      />
    );
  }

  const publishedCount = events.filter((event) => event.status === "published").length;
  const ticketCount = events.reduce((total, event) => total + (event.sold || 0), 0);
  const seatCount = events.reduce((total, event) => total + event.capacity, 0);

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#7c3aed]">
            Your events, in good hands
          </p>
          <h1 className="text-4xl font-black tracking-[-0.06em] text-[#171738] sm:text-5xl">
            Event studio
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-slate-500">
            Create experiences, shape your ticket inventory, and keep every
            detail moving in the right direction.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManageReviews && (
            <button
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-black text-slate-600 transition hover:border-[#6366f1] hover:text-[#4f46e5]"
              onClick={() => setSection("reviews")}
              type="button"
            >
              Reviews
            </button>
          )}
          {canManageEvents && (
            <button
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-black text-slate-600 transition hover:border-[#6366f1] hover:text-[#4f46e5]"
              onClick={() => setSection("users")}
              type="button"
            >
              <UsersRound size={15} />
              Users
            </button>
          )}
          {canManageEvents && (
            <button
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-black text-slate-600 transition hover:border-[#6366f1] hover:text-[#4f46e5]"
              onClick={() => setSection("bookings")}
              type="button"
            >
              <Ticket size={15} />
              Bookings
            </button>
          )}
          {canManageEvents && <button
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-black text-slate-600 transition hover:border-[#6366f1] hover:text-[#4f46e5]"
            onClick={reloadEvents}
            type="button"
          >
            <RefreshCw size={15} />
            Refresh
          </button>}
          {canManageEvents && (
            <button
              className="inline-flex items-center gap-2 rounded-xl bg-[#171738] px-5 py-3 text-xs font-black text-white shadow-lg shadow-[#171738]/15 transition hover:-translate-y-0.5 hover:bg-[#3836a8]"
              onClick={() => setFormEvent(null)}
              type="button"
            >
              <Plus size={16} />
              Create event
            </button>
          )}
        </div>
      </div>
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        <StatCard
          detail={`${events.length} total in your workspace`}
          icon={Layers3}
          label="Events"
          value={events.length}
        />
        <StatCard
          detail="Visible to the public"
          icon={CalendarDays}
          label="Published"
          value={publishedCount}
        />
        <StatCard
          detail={`${seatCount} total seats across events`}
          icon={UsersRound}
          label="Tickets booked"
          value={ticketCount}
        />
      </div>

      {error && (
        <div
          className="mb-5 flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
          role="alert"
        >
          <CircleAlert size={17} />
          {error}
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-black tracking-tight text-slate-800">
          All events
        </h2>
        <span className="text-xs font-bold text-slate-400">
          Sorted by most recently created
        </span>
      </div>

      {loading ? (
        <div className="grid gap-4">
          {[1, 2, 3].map((item) => (
            <div className="h-36 animate-pulse rounded-3xl bg-slate-200/70" key={item} />
          ))}
        </div>
      ) : events.length === 0 ? (
        <section className="rounded-[2rem] border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center">
          <span className="mx-auto mb-5 grid size-16 place-items-center rounded-3xl bg-[#eef2ff] text-[#4f46e5]">
            <Ticket size={28} />
          </span>
          <h2 className="text-2xl font-black tracking-tight text-slate-800">
            Your first event starts here
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
            Create a draft, add ticket categories, then publish when you&apos;re
            ready for guests.
          </p>
          <button
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#171738] px-5 py-3 text-xs font-black text-white"
            onClick={() => setFormEvent(null)}
            type="button"
          >
            Create your first event
            <ArrowUpRight size={15} />
          </button>
        </section>
      ) : (
        <div className="grid gap-4">
          {events.map((event) => (
            <EventRow
              busy={busyEventId === event.id}
              event={event}
              key={event.id}
              now={now}
              onAddSeats={addSeats}
              onDelete={deleteEvent}
              onEdit={setFormEvent}
              onStatus={changeStatus}
              canManage={canManageEvents}
            />
          ))}
        </div>
      )}
    </main>
  );
}
