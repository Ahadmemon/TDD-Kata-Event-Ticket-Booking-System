import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  MapPin,
  Ticket,
  XCircle,
} from "lucide-react";
import { apiRequest, getApiErrorMessage } from "../api";
import { formatCurrency, formatDateTime } from "../formatters";
import useCurrentTime from "../useCurrentTime";
import ReviewPanel from "./ReviewPanel";

export default function BookingsPanel({
  token,
  onNotice,
  onSessionExpired,
  onNotificationsChanged,
}) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState("");
  const now = useCurrentTime();

  const fetchBookings = useCallback(
    () => apiRequest("/bookings/me", { token }),
    [token],
  );

  useEffect(() => {
    let active = true;
    fetchBookings()
      .then((data) => {
        if (active) setBookings(data.bookings);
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
  }, [fetchBookings, onSessionExpired]);

  async function reloadBookings() {
    setLoading(true);
    setError("");
    try {
      const data = await fetchBookings();
      setBookings(data.bookings);
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function cancelBooking(booking) {
    setCancellingId(booking.id);
    setError("");
    try {
      const data = await apiRequest(`/bookings/${booking.id}/cancel`, {
        method: "POST",
        token,
      });
      setBookings((current) =>
        current.map((item) =>
          item.id === booking.id
            ? { ...data.booking, event: item.event }
            : item,
        ),
      );
      await onNotificationsChanged?.();
      onNotice("Booking cancelled. Your tickets are available again.");
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setCancellingId("");
    }
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#7c3aed]">
            Your plans, all in one place
          </p>
          <h1 className="text-4xl font-black tracking-[-0.06em] text-[#171738] sm:text-5xl">
            My tickets
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-slate-500">
            Every great night out starts here. Keep your bookings close and your
            calendar ready.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-[#e0e7ff] bg-white px-4 py-3 text-sm font-bold text-[#6366f1]">
          <Ticket size={17} />
          {bookings.length} {bookings.length === 1 ? "booking" : "bookings"}
        </div>
      </div>

      {error && (
        <div
          className="mb-6 flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
          role="alert"
        >
          <CircleAlert size={17} />
          {error}
          <button
            className="ml-auto text-xs font-black underline"
            onClick={reloadBookings}
            type="button"
          >
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4">
          {[1, 2].map((item) => (
            <div
              className="h-36 animate-pulse rounded-3xl bg-slate-200/70"
              key={item}
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <section className="rounded-[2rem] border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center">
          <span className="mx-auto mb-5 grid size-16 place-items-center rounded-3xl bg-[#eef2ff] text-[#4f46e5]">
            <CalendarDays size={28} />
          </span>
          <h2 className="text-2xl font-black tracking-tight text-slate-800">
            Nothing on your calendar yet
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
            Find an event that sounds like you and make a plan worth looking
            forward to.
          </p>
        </section>
      ) : (
        <div className="grid gap-4">
          {bookings.map((booking) => {
            const event = booking.event;
            const canCancel =
              booking.status === "confirmed" &&
              event &&
              now > 0 && new Date(event.startsAt).getTime() > now;

            return (
              <article
                className="grid gap-5 rounded-[1.65rem] border border-slate-200/80 bg-white p-5 shadow-[0_10px_35px_-28px_rgba(30,27,75,0.14)] sm:grid-cols-[1fr_auto] sm:items-center sm:p-6"
                key={booking.id}
              >
                <div className="flex items-start gap-4">
                  <span className="hidden size-14 shrink-0 place-items-center rounded-2xl bg-[#eef2ff] text-[#6366f1] sm:grid">
                    <Ticket size={23} />
                  </span>
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
                          booking.status === "confirmed"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {booking.status === "confirmed" ? (
                          <CheckCircle2 size={12} />
                        ) : (
                          <XCircle size={12} />
                        )}
                        {booking.status}
                      </span>
                      <span className="text-[11px] font-bold text-slate-400">
                        Ref. {booking.id.slice(-8).toUpperCase()}
                      </span>
                    </div>
                    <h2 className="truncate text-lg font-black tracking-tight text-slate-900">
                      {event?.title || booking.ticketTypeName}
                    </h2>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-slate-500">
                      {event?.startsAt && (
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={14} className="text-[#818cf8]" />
                          {formatDateTime(event.startsAt)}
                        </span>
                      )}
                      {event?.venue?.name && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin size={14} className="text-[#818cf8]" />
                          {event.venue.name}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 size={14} className="text-[#818cf8]" />
                        Booked {formatDateTime(booking.bookedAt)}
                      </span>
                    </div>
                    {booking.attendees?.length > 0 && (
                      <p className="mt-3 text-xs leading-5 text-slate-500">
                        Attendees: {booking.attendees.map((attendee) => `${attendee.name} (${attendee.age})`).join(", ")}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 sm:justify-end sm:border-0 sm:pt-0">
                  <div className="sm:text-right">
                    <p className="text-sm font-black text-slate-800">
                      {booking.tickets} × {formatCurrency(booking.unitPrice, booking.currency)}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-400">
                      {booking.ticketTypeName}
                    </p>
                    <p className="mt-1 text-base font-black text-[#4f46e5]">
                      {formatCurrency(booking.totalPrice, booking.currency)}
                    </p>
                  </div>
                  {canCancel ? (
                    <button
                      className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-3 text-xs font-black text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                      disabled={cancellingId === booking.id}
                      onClick={() => cancelBooking(booking)}
                      type="button"
                    >
                      {cancellingId === booking.id ? "Cancelling..." : "Cancel booking"}
                      <ArrowUpRight size={14} />
                    </button>
                  ) : booking.status === "confirmed" ? (
                    <span className="rounded-xl bg-slate-50 px-4 py-3 text-xs font-bold text-slate-400">
                      Cancellation closed
                    </span>
                  ) : null}
                </div>
                {booking.status === "confirmed" &&
                  event?.endsAt &&
                  new Date(event.endsAt).getTime() <= now && (
                    <div className="sm:col-span-2">
                      <ReviewPanel
                        eventId={booking.eventId}
                        onSessionExpired={onSessionExpired}
                        token={token}
                      />
                    </div>
                  )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
