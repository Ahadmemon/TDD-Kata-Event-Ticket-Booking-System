import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Star,
  Ticket,
} from "lucide-react";
import { formatCurrency, formatDateTime } from "../formatters";

const categoryColors = {
  concert: "from-[#f2b080] to-[#f3d9b4]",
  conference: "from-[#c4b5fd] to-[#ddd6fe]",
  theatre: "from-[#dca9a2] to-[#f1d4c5]",
  sports: "from-[#a8b7d4] to-[#dce4ef]",
};

function getAvailability(ticketType) {
  return Math.max(0, ticketType.available ?? ticketType.capacity - ticketType.sold);
}

export default function EventCard({ event, now, onBook, signedIn, onSignIn }) {
  const firstTicket = event.ticketTypes?.[0];
  const [ticketTypeId, setTicketTypeId] = useState(firstTicket?.id || "");
  const [tickets, setTickets] = useState(1);
  const [imageFailed, setImageFailed] = useState(false);
  const [attendeeFormOpen, setAttendeeFormOpen] = useState(false);
  const [attendees, setAttendees] = useState([]);

  const selectedTicket = useMemo(
    () => event.ticketTypes?.find((ticket) => ticket.id === ticketTypeId) || firstTicket,
    [event.ticketTypes, firstTicket, ticketTypeId],
  );
  const available = selectedTicket ? getAvailability(selectedTicket) : 0;
  const maxPerOrder = event.bookingLimits?.maxPerOrder ?? 10;
  const minimum = event.bookingLimits?.minPerOrder ?? 1;
  const maxTickets = Math.min(available, maxPerOrder);
  const selectedTickets = Math.min(
    Math.max(Number(tickets), minimum),
    maxTickets,
  );
  const started = now > 0 && new Date(event.startsAt).getTime() <= now;
  const disabled = !selectedTicket || maxTickets < minimum || started;
  const coverClass =
    categoryColors[event.category?.toLowerCase()] || "from-[#c4b5fd] to-[#ddd6fe]";
  const image = event.images?.[0];
  const lowestPrice = Math.min(
    ...(event.ticketTypes || []).map((ticket) => ticket.price),
  );

  function submitBooking() {
    if (!selectedTicket || disabled) return;
    if (!signedIn) {
      onSignIn();
      return;
    }
    setAttendees(
      Array.from({ length: selectedTickets }, () => ({ name: "", age: "" })),
    );
    setAttendeeFormOpen(true);
  }

  async function confirmBooking(submitEvent) {
    submitEvent.preventDefault();
    const booked = await onBook(event, {
      tickets: selectedTickets,
      ticketTypeId: event.ticketTypes.length > 1 ? selectedTicket.id : undefined,
      attendees: attendees.map((attendee) => ({
        name: attendee.name.trim(),
        age: Number(attendee.age),
      })),
    });
    if (booked) setAttendeeFormOpen(false);
  }

  const ageRestriction = event.ageRestriction ?? {};
  const hasMinimum = ageRestriction.minAge !== null && ageRestriction.minAge !== undefined;
  const hasMaximum = ageRestriction.maxAge !== null && ageRestriction.maxAge !== undefined;
  const ageRule = hasMinimum && hasMaximum
    ? `${ageRestriction.minAge} to ${ageRestriction.maxAge}`
    : hasMinimum
      ? `${ageRestriction.minAge}+`
      : hasMaximum
        ? `up to ${ageRestriction.maxAge}`
        : "";

  return (
    <article
      className="group overflow-hidden rounded-[1.65rem] border border-slate-200/80 bg-white shadow-[0_12px_40px_-30px_rgba(30,27,75,0.14)] transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-[#6366f1]/45 hover:shadow-[0_18px_40px_-24px_rgba(30,27,75,0.28)]"
    >
      <div className={`relative h-52 overflow-hidden bg-gradient-to-br ${coverClass}`}>
        {image && !imageFailed ? (
          <img
            alt=""
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            onError={() => setImageFailed(true)}
            src={image}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="absolute -left-7 top-12 size-44 rounded-full border border-white/50" />
            <div className="absolute -right-8 -top-20 size-60 rounded-full border border-white/50" />
            <div className="absolute bottom-[-80px] left-1/3 size-52 rounded-full bg-white/25 blur-xl" />
            <span className="relative grid size-24 place-items-center rounded-[2rem] border border-white/60 bg-white/35 text-[#24224f] shadow-xl backdrop-blur-md">
              <CalendarDays size={39} strokeWidth={1.5} />
            </span>
          </div>
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-4">
          <span className="rounded-full border border-white/60 bg-white/85 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[#3730a3] backdrop-blur">
            {event.category}
          </span>
          <span className="rounded-full bg-[#171738]/90 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
            {formatCurrency(lowestPrice, event.currency)}+
          </span>
        </div>
        {available === 0 && (
          <span className="absolute bottom-4 left-4 rounded-full bg-slate-900/80 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-white">
            Sold out
          </span>
        )}
      </div>

      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#6366f1]">
              <CalendarDays size={14} />
              {formatDateTime(event.startsAt, { weekday: "long", hour: undefined, minute: undefined })}
            </p>
            <h2 className="text-xl font-black leading-tight tracking-[-0.04em] text-slate-900">
              {event.title}
            </h2>
            {event.reviewSummary?.total > 0 && (
              <p className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-slate-500">
                <Star className="fill-amber-400 text-amber-400" size={13} />
                {event.reviewSummary.averageRating.toFixed(1)} (
                {event.reviewSummary.total})
              </p>
            )}
          </div>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#eef2ff] text-[#6366f1] transition group-hover:bg-[#fbbf24] group-hover:text-[#24224f]">
            <ArrowUpRight size={17} />
          </span>
        </div>

        <p className="mb-5 line-clamp-2 min-h-10 text-sm leading-5 text-slate-500">
          {event.description || "A memorable experience is waiting for you."}
        </p>
        {ageRule && (
          <p className="mb-4 text-xs font-bold text-amber-700">
            Age requirement: {ageRule}
          </p>
        )}

        <div className="mb-5 space-y-2 border-b border-slate-100 pb-5 text-xs font-semibold text-slate-500">
          <p className="flex items-center gap-2">
            <Clock3 size={14} className="text-[#818cf8]" />
            {formatDateTime(event.startsAt)}
          </p>
          <p className="flex items-center gap-2">
            <MapPin size={14} className="text-[#818cf8]" />
            <span className="truncate">
              {event.venue?.name}
              {event.venue?.city ? ` · ${event.venue.city}` : ""}
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-3 min-[400px]:flex-row min-[400px]:items-end min-[400px]:justify-between">
          <div className="min-w-0 flex-1">
            {event.ticketTypes?.length > 1 && (
              <label className="mb-2 block">
                <span className="sr-only">Ticket type</span>
                <select
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 outline-none focus:border-[#6366f1]"
                  disabled={attendeeFormOpen}
                  onChange={(change) => {
                    setTicketTypeId(change.target.value);
                    setTickets(1);
                  }}
                  value={selectedTicket?.id}
                >
                  {event.ticketTypes.map((ticket) => (
                    <option key={ticket.id} value={ticket.id}>
                      {ticket.name} · {formatCurrency(ticket.price, event.currency)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {selectedTicket && (
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor={`tickets-${event.id}`}>
                  Number of tickets
                </label>
                <select
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 outline-none focus:border-[#6366f1] disabled:opacity-50"
                  disabled={disabled || attendeeFormOpen}
                  id={`tickets-${event.id}`}
                  onChange={(change) => setTickets(change.target.value)}
                  value={selectedTickets}
                >
                  {Array.from(
                    { length: Math.max(0, maxTickets - minimum + 1) },
                    (_, index) => minimum + index,
                  ).map((count) => (
                    <option key={count} value={count}>
                      {count} {count === 1 ? "ticket" : "tickets"}
                    </option>
                  ))}
                </select>
                <span className="truncate text-[11px] font-semibold text-slate-400">
                  {available} left
                </span>
              </div>
            )}
          </div>
          {!attendeeFormOpen && <button
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#171738] px-4 py-3 text-xs font-black text-white transition hover:bg-[#3836a8] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 min-[400px]:w-auto"
            disabled={disabled}
            onClick={submitBooking}
            type="button"
          >
            {!signedIn ? "Sign in to book" : disabled ? "Unavailable" : "Book"}
            {signedIn && !disabled ? <Check size={14} /> : <Ticket size={14} />}
          </button>}
        </div>
        {attendeeFormOpen && (
          <form className="mt-5 space-y-3 border-t border-slate-100 pt-4" onSubmit={confirmBooking}>
            <h3 className="text-sm font-black text-slate-800">Attendee details</h3>
            <p className="text-xs font-semibold text-slate-500">
              {selectedTickets} × {selectedTicket.name} ·{" "}
              {formatCurrency(selectedTicket.price * selectedTickets, event.currency)} total
            </p>
            {attendees.map((attendee, index) => (
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem]" key={index}>
                <label className="text-xs font-bold text-slate-600">
                  Attendee {index + 1} name
                  <input
                    autoComplete="name"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    maxLength={100}
                    onChange={(change) =>
                      setAttendees((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, name: change.target.value }
                            : item,
                        ),
                      )
                    }
                    required
                    value={attendee.name}
                  />
                </label>
                <label className="text-xs font-bold text-slate-600">
                  Age
                  <input
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    max="120"
                    min="0"
                    onChange={(change) =>
                      setAttendees((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, age: change.target.value }
                            : item,
                        ),
                      )
                    }
                    required
                    step="1"
                    type="number"
                    value={attendee.age}
                  />
                </label>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                className="rounded-lg bg-[#171738] px-4 py-2.5 text-xs font-black text-white"
                type="submit"
              >
                Confirm booking
              </button>
              <button
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600"
                onClick={() => setAttendeeFormOpen(false)}
                type="button"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </article>
  );
}
