const mongoose = require("mongoose");

function cloneEvent(event) {
  return {
    ...event,
    _id: event._id,
    startsAt: new Date(event.startsAt),
    endsAt: new Date(event.endsAt),
    registrationDeadline: new Date(event.registrationDeadline),
    bookingLimits: { ...event.bookingLimits },
    ticketTypes: event.ticketTypes.map((ticketType) => ({
      ...ticketType,
      _id: ticketType._id,
    })),
  };
}

function cloneBooking(booking) {
  return {
    ...booking,
    _id: booking._id,
    attendees: (booking.attendees ?? []).map((attendee) => ({ ...attendee })),
    bookedAt: new Date(booking.bookedAt),
    cancelledAt: booking.cancelledAt ? new Date(booking.cancelledAt) : null,
  };
}

function makeQuery(value) {
  let result = value;
  const query = {
    session() {
      return query;
    },
    sort() {
      return query;
    },
    populate() {
      return query;
    },
    skip(count) {
      if (Array.isArray(result)) result = result.slice(count);
      return query;
    },
    limit(count) {
      if (Array.isArray(result)) result = result.slice(0, count);
      return query;
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return query;
}

function createBookingModelStub(seedEvents = []) {
  const events = new Map(
    seedEvents.map((event) => [String(event._id), cloneEvent(event)]),
  );
  const bookings = new Map();
  let transactions = 0;
  const session = {
    async withTransaction(callback) {
      transactions += 1;
      return callback();
    },
    async endSession() {},
  };

  class EventDocument {
    constructor(event) {
      Object.assign(this, cloneEvent(event));
    }

    async save() {
      events.set(String(this._id), cloneEvent(this));
      return this;
    }
  }

  class BookingDocument {
    constructor(booking) {
      Object.assign(this, booking);
      this._id = booking._id ?? new mongoose.Types.ObjectId();
      this.bookedAt = new Date(booking.bookedAt);
      this.cancelledAt = booking.cancelledAt ?? null;
    }

    toObject() {
      return cloneBooking(this);
    }

    async save() {
      bookings.set(String(this._id), cloneBooking(this));
      return this;
    }
  }

  const EventModel = {
    findById(id) {
      const event = events.get(String(id));
      return makeQuery(event ? new EventDocument(event) : null);
    },
  };

  const BookingModel = {
    find(filter) {
      const matches = [...bookings.values()].filter((booking) =>
        Object.entries(filter).every(
          ([key, value]) => String(booking[key]) === String(value),
        ),
      );
      return makeQuery(matches.map((booking) => new BookingDocument(booking)));
    },
    async countDocuments(filter) {
      return [...bookings.values()].filter((booking) =>
        Object.entries(filter).every(
          ([key, value]) => String(booking[key]) === String(value),
        ),
      ).length;
    },
    findOne(filter) {
      const match = [...bookings.values()].find((booking) =>
        Object.entries(filter).every(
          ([key, value]) => String(booking[key]) === String(value),
        ),
      );
      return makeQuery(match ? new BookingDocument(match) : null);
    },
    async create(docs) {
      const created = docs.map((doc) => new BookingDocument(doc));
      for (const booking of created) {
        bookings.set(String(booking._id), cloneBooking(booking));
      }
      return created;
    },
  };

  return {
    BookingModel,
    EventModel,
    getBookings: () => [...bookings.values()].map(cloneBooking),
    getEvent: (id) => {
      const event = events.get(String(id));
      return event ? cloneEvent(event) : null;
    },
    getTransactionCount: () => transactions,
    seedBooking(booking) {
      const doc = new BookingDocument(booking);
      bookings.set(String(doc._id), cloneBooking(doc));
      return String(doc._id);
    },
    startSession: async () => session,
  };
}

module.exports = { createBookingModelStub };
