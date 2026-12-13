import { useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { currencyCodes } from "../formatters";

function toLocalDateTime(value) {
  const date = value ? new Date(value) : new Date();
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function defaultForm(event) {
  if (event) {
    return {
      eventCode: event.eventCode,
      title: event.title,
      description: event.description || "",
      category: event.category,
      currency: event.currency || "USD",
      startsAt: toLocalDateTime(event.startsAt),
      endsAt: toLocalDateTime(event.endsAt),
      registrationDeadline: toLocalDateTime(event.registrationDeadline),
      venue: {
        name: event.venue?.name || "",
        address: event.venue?.address || "",
        city: event.venue?.city || "",
        country: event.venue?.country || "",
      },
      imagesText: (event.images || []).join(", "),
      ticketTypes: (event.ticketTypes || []).map((ticket) => ({
        id: ticket.id,
        name: ticket.name,
        description: ticket.description || "",
        price: String(ticket.price),
        capacity: String(ticket.capacity),
        sold: ticket.sold || 0,
      })),
      bookingLimits: {
        minPerOrder: String(event.bookingLimits?.minPerOrder ?? 1),
        maxPerOrder: String(event.bookingLimits?.maxPerOrder ?? 10),
        maxPerUser: String(event.bookingLimits?.maxPerUser ?? 10),
      },
      ageRestriction: {
        minAge: event.ageRestriction?.minAge ?? "",
        maxAge: event.ageRestriction?.maxAge ?? "",
      },
    };
  }

  const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60 * 1000);
  const deadline = new Date(startsAt.getTime() - 24 * 60 * 60 * 1000);
  return {
    eventCode: "",
    title: "",
    description: "",
    category: "concert",
    currency: "INR",
    startsAt: toLocalDateTime(startsAt),
    endsAt: toLocalDateTime(endsAt),
    registrationDeadline: toLocalDateTime(deadline),
    venue: { name: "", address: "", city: "", country: "" },
    imagesText: "",
    ticketTypes: [
      {
        name: "General admission",
        description: "",
        price: "25",
        capacity: "100",
        sold: 0,
      },
    ],
    bookingLimits: { minPerOrder: "1", maxPerOrder: "10", maxPerUser: "10" },
    ageRestriction: { minAge: "", maxAge: "" },
  };
}

function Field({ label, className = "", children }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-2 block text-xs font-black uppercase tracking-wider text-slate-500">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#6366f1] focus:ring-4 focus:ring-[#6366f1]/10";

export default function EventForm({ event, busy, onCancel, onSubmit }) {
  const [form, setForm] = useState(() => defaultForm(event));
  const capacity = form.ticketTypes.reduce(
    (total, ticket) => total + (Number(ticket.capacity) || 0),
    0,
  );

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateVenue(key, value) {
    setForm((current) => ({
      ...current,
      venue: { ...current.venue, [key]: value },
    }));
  }

  function updateTicket(index, key, value) {
    setForm((current) => ({
      ...current,
      ticketTypes: current.ticketTypes.map((ticket, ticketIndex) =>
        ticketIndex === index ? { ...ticket, [key]: value } : ticket,
      ),
    }));
  }

  function addTicketType() {
    setForm((current) => ({
      ...current,
      ticketTypes: [
        ...current.ticketTypes,
        { name: "", description: "", price: "0", capacity: "1", sold: 0 },
      ],
    }));
  }

  function removeTicketType(index) {
    setForm((current) => ({
      ...current,
      ticketTypes: current.ticketTypes.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  function handleSubmit(submitEvent) {
    submitEvent.preventDefault();
    const ticketTypes = form.ticketTypes.map((ticket) => ({
      ...(ticket.id ? { id: ticket.id } : {}),
      name: ticket.name.trim(),
      description: ticket.description.trim(),
      price: Number(ticket.price),
      capacity: Number(ticket.capacity),
    }));
    onSubmit({
      eventCode: form.eventCode.trim(),
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category.trim(),
      currency: form.currency,
      startsAt: new Date(form.startsAt).toISOString(),
      endsAt: new Date(form.endsAt).toISOString(),
      registrationDeadline: new Date(form.registrationDeadline).toISOString(),
      venue: {
        name: form.venue.name.trim(),
        address: form.venue.address.trim(),
        city: form.venue.city.trim(),
        country: form.venue.country.trim(),
      },
      images: form.imagesText
        .split(",")
        .map((image) => image.trim())
        .filter(Boolean),
      capacity,
      ticketTypes,
      bookingLimits: {
        minPerOrder: Number(form.bookingLimits.minPerOrder),
        maxPerOrder: Number(form.bookingLimits.maxPerOrder),
        maxPerUser: Number(form.bookingLimits.maxPerUser),
      },
      ageRestriction: {
        minAge: form.ageRestriction.minAge === "" ? null : Number(form.ageRestriction.minAge),
        maxAge: form.ageRestriction.maxAge === "" ? null : Number(form.ageRestriction.maxAge),
      },
    });
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            className="mb-4 inline-flex items-center gap-2 text-xs font-black text-slate-400 transition hover:text-[#171738]"
            onClick={onCancel}
            type="button"
          >
            <ArrowLeft size={15} />
            Back to events
          </button>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[#7c3aed]">
            {event ? "Event details" : "Create something memorable"}
          </p>
          <h2 className="mt-2 text-3xl font-black tracking-[-0.05em] text-[#171738]">
            {event ? "Edit event" : "New event"}
          </h2>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-[#eef2ff] px-4 py-3 text-sm font-bold text-[#4f46e5]">
          <CalendarDays size={17} />
          {capacity} total seats
        </div>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
        <h3 className="mb-5 text-lg font-black tracking-tight text-slate-800">
          Event information
        </h3>
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Event code">
            <input
              className={inputClass}
              maxLength={32}
              onChange={(change) => updateField("eventCode", change.target.value)}
              placeholder="SUMMER-CONCERT-2027"
              required
              value={form.eventCode}
            />
          </Field>
          <Field label="Category">
            <input
              className={inputClass}
              maxLength={80}
              onChange={(change) => updateField("category", change.target.value)}
              placeholder="concert, conference, sports..."
              required
              value={form.category}
            />
          </Field>
          <Field label="Currency">
            <select
              className={inputClass}
              onChange={(change) => updateField("currency", change.target.value)}
              value={form.currency}
            >
              {currencyCodes.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </Field>
          <Field className="md:col-span-2" label="Event name">
            <input
              className={inputClass}
              maxLength={150}
              onChange={(change) => updateField("title", change.target.value)}
              placeholder="Give your event a name"
              required
              value={form.title}
            />
          </Field>
          <Field className="md:col-span-2" label="Description">
            <textarea
              className={`${inputClass} min-h-28 resize-y`}
              maxLength={5000}
              onChange={(change) => updateField("description", change.target.value)}
              placeholder="What should guests know?"
              value={form.description}
            />
          </Field>
          <Field label="Starts">
            <input
              className={inputClass}
              onChange={(change) => updateField("startsAt", change.target.value)}
              required
              type="datetime-local"
              value={form.startsAt}
            />
          </Field>
          <Field label="Ends">
            <input
              className={inputClass}
              onChange={(change) => updateField("endsAt", change.target.value)}
              required
              type="datetime-local"
              value={form.endsAt}
            />
          </Field>
          <Field className="md:col-span-2" label="Registration deadline">
            <input
              className={inputClass}
              onChange={(change) =>
                updateField("registrationDeadline", change.target.value)
              }
              required
              type="datetime-local"
              value={form.registrationDeadline}
            />
          </Field>
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
        <h3 className="mb-5 text-lg font-black tracking-tight text-slate-800">
          Venue and imagery
        </h3>
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Venue name">
            <input
              className={inputClass}
              maxLength={150}
              onChange={(change) => updateVenue("name", change.target.value)}
              placeholder="The Grand Hall"
              required
              value={form.venue.name}
            />
          </Field>
          <Field label="Address">
            <input
              className={inputClass}
              maxLength={250}
              onChange={(change) => updateVenue("address", change.target.value)}
              placeholder="Street address"
              value={form.venue.address}
            />
          </Field>
          <Field label="City">
            <input
              className={inputClass}
              maxLength={100}
              onChange={(change) => updateVenue("city", change.target.value)}
              placeholder="City"
              value={form.venue.city}
            />
          </Field>
          <Field label="Country">
            <input
              className={inputClass}
              maxLength={100}
              onChange={(change) => updateVenue("country", change.target.value)}
              placeholder="Country"
              value={form.venue.country}
            />
          </Field>
          <Field className="md:col-span-2" label="Image URLs">
            <input
              className={inputClass}
              onChange={(change) => updateField("imagesText", change.target.value)}
              placeholder="https://example.com/image.jpg (separate multiple URLs with commas)"
              value={form.imagesText}
            />
          </Field>
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black tracking-tight text-slate-800">
              Ticket types
            </h3>
            <p className="mt-1 text-xs font-medium text-slate-400">
              Set the price and capacity for each category. Total capacity is
              calculated automatically.
            </p>
          </div>
          <button
            className="inline-flex items-center gap-2 rounded-xl border border-[#e0e7ff] bg-[#f8fafc] px-3.5 py-2.5 text-xs font-black text-[#4f46e5] transition hover:bg-[#eef2ff]"
            onClick={addTicketType}
            type="button"
          >
            <Plus size={15} />
            Add ticket type
          </button>
        </div>
        <div className="space-y-4">
          {form.ticketTypes.map((ticket, index) => (
            <div
              className="rounded-2xl border border-slate-200 bg-[#f8fafc] p-4 sm:p-5"
              key={ticket.id || `new-${index}`}
            >
              <div className="mb-4 flex items-center justify-between">
                <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Ticket type {index + 1}
                  {ticket.sold > 0 && (
                    <span className="ml-2 normal-case tracking-normal text-[#6366f1]">
                      · {ticket.sold} sold
                    </span>
                  )}
                </p>
                <button
                  aria-label={`Remove ticket type ${index + 1}`}
                  className="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={form.ticketTypes.length === 1 || ticket.sold > 0}
                  onClick={() => removeTicketType(index)}
                  type="button"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Name">
                  <input
                    className={inputClass}
                    maxLength={80}
                    onChange={(change) => updateTicket(index, "name", change.target.value)}
                    required
                    value={ticket.name}
                  />
                </Field>
                <Field label={`Price (${form.currency})`}>
                  <input
                    className={inputClass}
                    min="0"
                    onChange={(change) => updateTicket(index, "price", change.target.value)}
                    required
                    step="0.01"
                    type="number"
                    value={ticket.price}
                  />
                </Field>
                <Field label="Capacity">
                  <input
                    className={inputClass}
                    min={Math.max(1, ticket.sold)}
                    onChange={(change) =>
                      updateTicket(index, "capacity", change.target.value)
                    }
                    required
                    step="1"
                    type="number"
                    value={ticket.capacity}
                  />
                </Field>
                <Field label="Description">
                  <input
                    className={inputClass}
                    maxLength={500}
                    onChange={(change) =>
                      updateTicket(index, "description", change.target.value)
                    }
                    placeholder="Optional"
                    value={ticket.description}
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
        <h3 className="mb-5 text-lg font-black tracking-tight text-slate-800">
          Booking limits
        </h3>
        <div className="grid gap-5 sm:grid-cols-3">
          {[
            ["minPerOrder", "Minimum per order"],
            ["maxPerOrder", "Maximum per order"],
            ["maxPerUser", "Maximum per guest"],
          ].map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                className={inputClass}
                min="1"
                onChange={(change) =>
                  setForm((current) => ({
                    ...current,
                    bookingLimits: {
                      ...current.bookingLimits,
                      [key]: change.target.value,
                    },
                  }))
                }
                required
                step="1"
                type="number"
                value={form.bookingLimits[key]}
              />
            </Field>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
        <h3 className="text-lg font-black tracking-tight text-slate-800">
          Age requirements
        </h3>
        <p className="mb-5 mt-1 text-sm text-slate-500">
          Leave both fields empty if the event has no age restriction.
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          {[
            ["minAge", "Minimum age"],
            ["maxAge", "Maximum age"],
          ].map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                className={inputClass}
                max="120"
                min="0"
                onChange={(change) =>
                  setForm((current) => ({
                    ...current,
                    ageRestriction: {
                      ...current.ageRestriction,
                      [key]: change.target.value,
                    },
                  }))
                }
                placeholder="No limit"
                step="1"
                type="number"
                value={form.ageRestriction[key]}
              />
            </Field>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap justify-end gap-3 pb-6">
        <button
          className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-black text-slate-500 transition hover:bg-slate-50"
          onClick={onCancel}
          type="button"
        >
          Discard
        </button>
        <button
          className="inline-flex items-center gap-2 rounded-xl bg-[#171738] px-6 py-3 text-sm font-black text-white shadow-lg shadow-[#171738]/15 transition hover:-translate-y-0.5 hover:bg-[#3836a8] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy}
          type="submit"
        >
          <Save size={16} />
          {busy ? "Saving..." : event ? "Save changes" : "Create draft"}
        </button>
      </div>
    </form>
  );
}
