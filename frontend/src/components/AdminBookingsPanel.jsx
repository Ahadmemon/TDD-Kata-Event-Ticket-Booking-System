import { useCallback, useEffect, useState } from "react";
import { CircleAlert, RefreshCw, Ticket, UserRound } from "lucide-react";
import { apiRequest, getApiErrorMessage } from "../api";
import { formatCurrency, formatDateTime } from "../formatters";

export default function AdminBookingsPanel({
  token,
  onNotice,
  onSessionExpired,
  onBack,
}) {
  const [bookings, setBookings] = useState([]);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("confirmed");
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const fetchBookings = useCallback(async (page = 1) => {
    const params = new URLSearchParams({
      page: String(page),
      limit: "20",
      status,
    });
    if (query) params.set("search", query);
    return apiRequest(`/admin/bookings?${params}`, { token });
  }, [query, status, token]);

  const loadBookings = useCallback(async (page = 1) => {
    const result = await fetchBookings(page);
    setBookings(result.bookings);
    setPagination(result.pagination);
  }, [fetchBookings]);

  useEffect(() => {
    let active = true;
    fetchBookings()
      .then((result) => {
        if (!active) return;
        setBookings(result.bookings);
        setPagination(result.pagination);
        setError("");
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.status === 401) onSessionExpired();
        setError(getApiErrorMessage(requestError));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [fetchBookings, onSessionExpired]);

  async function cancelBooking(booking) {
    if (!window.confirm(`Cancel booking ${booking.id.slice(-8).toUpperCase()}?`)) return;
    setBusyId(booking.id);
    setError("");
    try {
      await apiRequest(`/admin/bookings/${booking.id}/cancel`, {
        method: "POST",
        token,
      });
      onNotice("Booking cancelled and ticket availability restored.");
      await loadBookings(pagination?.page ?? 1);
    } catch (requestError) {
      if (requestError.status === 401) onSessionExpired();
      setError(getApiErrorMessage(requestError));
    } finally {
      setBusyId("");
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    setQuery(search.trim());
    setLoading(true);
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#7c3aed]">
            Booking support
          </p>
          <h1 className="text-4xl font-black tracking-[-0.06em] text-[#171738]">
            All bookings
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Review ticket and attendee information. Admin cancellations restore event inventory.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600"
            onClick={onBack}
            type="button"
          >
            Back to events
          </button>
          <button
            aria-label="Refresh bookings"
            className="grid size-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600"
            onClick={() => {
              setLoading(true);
              loadBookings().catch((requestError) => setError(getApiErrorMessage(requestError)))
                .finally(() => setLoading(false));
            }}
            type="button"
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </div>

      <form className="mb-5 grid gap-2 sm:grid-cols-[1fr_12rem_auto]" onSubmit={submitSearch}>
        <input
          aria-label="Search booking reference"
          className="min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#6366f1]"
          maxLength={24}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by booking ID"
          value={search}
        />
        <select
          aria-label="Filter bookings by status"
          className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
          onChange={(event) => {
            setStatus(event.target.value);
            setLoading(true);
          }}
          value={status}
        >
          <option value="confirmed">Confirmed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button className="rounded-xl bg-[#171738] px-5 py-3 text-sm font-black text-white" type="submit">
          Search
        </button>
      </form>

      {error && (
        <p className="mb-5 flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm font-semibold text-rose-700" role="alert">
          <CircleAlert size={17} />
          {error}
        </p>
      )}
      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3].map((item) => <div className="h-36 animate-pulse rounded-2xl bg-slate-200" key={item} />)}
        </div>
      ) : bookings.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Ticket className="mx-auto text-[#6366f1]" size={30} />
          <h2 className="mt-4 text-xl font-black text-slate-800">No bookings found</h2>
        </section>
      ) : (
        <div className="space-y-3">
          {bookings.map((booking) => (
            <article className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-[1fr_auto]" key={booking.id}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-black text-slate-900">{booking.event?.title ?? booking.ticketTypeName}</h2>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${
                    booking.status === "confirmed" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                  }`}>
                    {booking.status}
                  </span>
                  <span className="break-all font-mono text-xs text-slate-400" title={`Booking ID ${booking.id}`}>
                    Ref. {booking.id}
                  </span>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500">
                  <UserRound size={15} />
                  {booking.user?.name ?? booking.userId}
                  {booking.user?.email ? ` · ${booking.user.email}` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  {booking.event?.startsAt && <span>{formatDateTime(booking.event.startsAt)}</span>}
                  <span>{booking.tickets} × {booking.ticketTypeName}</span>
                  <span>{formatCurrency(booking.totalPrice, booking.currency)}</span>
                  <span>Booked {formatDateTime(booking.bookedAt)}</span>
                </div>
                {booking.attendees?.length > 0 && (
                  <p className="mt-3 text-xs leading-5 text-slate-600">
                    Attendees: {booking.attendees.map((attendee) => `${attendee.name} (${attendee.age})`).join(", ")}
                  </p>
                )}
              </div>
              {booking.status === "confirmed" && (
                <button
                  className="self-center rounded-xl border border-rose-200 px-4 py-3 text-xs font-black text-rose-700 disabled:opacity-50"
                  disabled={busyId !== ""}
                  onClick={() => cancelBooking(booking)}
                  type="button"
                >
                  {busyId === booking.id ? "Cancelling..." : "Cancel booking"}
                </button>
              )}
            </article>
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-4 text-sm font-bold text-slate-500">
          <button
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:opacity-40"
            disabled={!pagination.hasPreviousPage || loading}
            onClick={() => {
              setLoading(true);
              loadBookings(pagination.page - 1).catch((requestError) => setError(getApiErrorMessage(requestError)))
                .finally(() => setLoading(false));
            }}
            type="button"
          >
            Previous
          </button>
          Page {pagination.page} of {pagination.totalPages}
          <button
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:opacity-40"
            disabled={!pagination.hasNextPage || loading}
            onClick={() => {
              setLoading(true);
              loadBookings(pagination.page + 1).catch((requestError) => setError(getApiErrorMessage(requestError)))
                .finally(() => setLoading(false));
            }}
            type="button"
          >
            Next
          </button>
        </div>
      )}
    </main>
  );
}
