const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const { createBookingService } = require("../../src/services/bookingService");
const { createBookingModelStub } = require("../../test-support/bookingModelStub");

const now = new Date("2027-01-01T12:00:00.000Z");
const userId = new mongoose.Types.ObjectId().toString();
const otherUserId = new mongoose.Types.ObjectId().toString();
const eligibleAttendee = { name: "Alex User", age: 30 };

function createEvent(overrides = {}) {
  const startsAt = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
  return {
    _id: new mongoose.Types.ObjectId(),
    eventCode: "BOOKING-TEST",
    title: "Booking workflow event",
    status: "published",
    startsAt,
    endsAt: new Date(startsAt.getTime() + 4 * 60 * 60 * 1000),
    registrationDeadline: new Date(startsAt.getTime() - 24 * 60 * 60 * 1000),
    bookingLimits: { minPerOrder: 1, maxPerOrder: 4, maxPerUser: 5 },
    ticketTypes: [
      {
        _id: new mongoose.Types.ObjectId(),
        name: "General",
        price: 19.99,
        capacity: 10,
        sold: 0,
      },
    ],
    ...overrides,
  };
}

function createService(event) {
  const stub = createBookingModelStub([event]);
  const service = createBookingService({
    BookingModel: stub.BookingModel,
    EventModel: stub.EventModel,
    startSession: stub.startSession,
    clock: () => now,
  });
  return { service, stub };
}

test("books tickets transactionally and saves the price at booking time", async () => {
  const event = createEvent();
  const { service, stub } = createService(event);
  const booking = await service.bookTickets(userId, String(event._id), {
    tickets: 2,
    attendees: [eligibleAttendee, { name: "Sam User", age: 28 }],
  });

  assert.equal(booking.userId, userId);
  assert.equal(booking.eventId, String(event._id));
  assert.equal(booking.ticketTypeName, "General");
  assert.equal(booking.tickets, 2);
  assert.equal(booking.unitPrice, 19.99);
  assert.equal(booking.totalPrice, 39.98);
  assert.equal(booking.currency, "USD");
  assert.deepEqual(booking.attendees, [
    eligibleAttendee,
    { name: "Sam User", age: 28 },
  ]);
  assert.equal(booking.status, "confirmed");
  assert.equal(stub.getEvent(event._id).ticketTypes[0].sold, 2);
  assert.equal(stub.getBookings().length, 1);
  assert.equal(stub.getTransactionCount(), 1);
});

test("snapshots the event currency when booking tickets", async () => {
  const event = createEvent({ currency: "EUR" });
  const { service } = createService(event);
  const booking = await service.bookTickets(userId, String(event._id), {
    tickets: 1,
    attendees: [eligibleAttendee],
  });

  assert.equal(booking.currency, "EUR");
});

test("rejects sold-out and over-limit orders without changing inventory", async () => {
  const event = createEvent({
    ticketTypes: [
      {
        _id: new mongoose.Types.ObjectId(),
        name: "General",
        price: 10,
        capacity: 2,
        sold: 1,
      },
    ],
  });
  const { service, stub } = createService(event);

  await assert.rejects(
    service.bookTickets(userId, String(event._id), {
      tickets: 2,
      attendees: [eligibleAttendee, eligibleAttendee],
    }),
    { statusCode: 409 },
  );
  await assert.rejects(
    service.bookTickets(userId, String(event._id), {
      tickets: 5,
      attendees: Array.from({ length: 5 }, () => eligibleAttendee),
    }),
    { statusCode: 400 },
  );
  assert.equal(stub.getEvent(event._id).ticketTypes[0].sold, 1);
  assert.equal(stub.getBookings().length, 0);
});

test("enforces the per-user maximum across multiple confirmed bookings", async () => {
  const event = createEvent({
    bookingLimits: { minPerOrder: 1, maxPerOrder: 4, maxPerUser: 3 },
  });
  const { service, stub } = createService(event);
  stub.seedBooking({
    userId,
    eventId: event._id,
    ticketTypeId: event.ticketTypes[0]._id,
    ticketTypeName: "General",
    tickets: 2,
    unitPrice: 19.99,
    totalPrice: 39.98,
    bookedAt: now,
    status: "confirmed",
  });

  await assert.rejects(
    service.bookTickets(userId, String(event._id), {
      tickets: 2,
      attendees: [eligibleAttendee, eligibleAttendee],
    }),
    { statusCode: 409 },
  );
  assert.equal(stub.getEvent(event._id).ticketTypes[0].sold, 0);
  assert.equal(stub.getBookings().length, 1);
});

test("requires explicit selection when an event has multiple ticket types", async () => {
  const firstTicketType = {
    _id: new mongoose.Types.ObjectId(),
    name: "General",
    price: 10,
    capacity: 10,
    sold: 0,
  };
  const secondTicketType = {
    _id: new mongoose.Types.ObjectId(),
    name: "VIP",
    price: 25,
    capacity: 5,
    sold: 0,
  };
  const event = createEvent({
    capacity: 15,
    ticketTypes: [firstTicketType, secondTicketType],
  });
  const { service, stub } = createService(event);

  await assert.rejects(
    service.bookTickets(userId, String(event._id), {
      tickets: 1,
      attendees: [eligibleAttendee],
    }),
    { statusCode: 400 },
  );
  const booking = await service.bookTickets(userId, String(event._id), {
    ticketTypeId: String(secondTicketType._id),
    tickets: 1,
    attendees: [eligibleAttendee],
  });
  assert.equal(booking.ticketTypeName, "VIP");
  assert.equal(booking.totalPrice, 25);
  assert.equal(stub.getEvent(event._id).ticketTypes[1].sold, 1);
});

test("cancels the owner's booking once and returns inventory", async () => {
  const event = createEvent();
  event.ticketTypes[0].sold = 3;
  const { service, stub } = createService(event);
  const bookingId = stub.seedBooking({
    userId,
    eventId: event._id,
    ticketTypeId: event.ticketTypes[0]._id,
    ticketTypeName: "General",
    tickets: 3,
    unitPrice: 19.99,
    totalPrice: 59.97,
    bookedAt: now,
    status: "confirmed",
  });

  const cancelled = await service.cancelBooking(userId, bookingId);
  assert.equal(cancelled.status, "cancelled");
  assert.equal(cancelled.tickets, 3);
  assert.ok(cancelled.cancelledAt);
  assert.equal(stub.getEvent(event._id).ticketTypes[0].sold, 0);

  await assert.rejects(
    service.cancelBooking(userId, bookingId),
    { statusCode: 409 },
  );
});

test("does not allow another user to cancel a booking", async () => {
  const event = createEvent();
  event.ticketTypes[0].sold = 1;
  const { service, stub } = createService(event);
  const bookingId = stub.seedBooking({
    userId,
    eventId: event._id,
    ticketTypeId: event.ticketTypes[0]._id,
    ticketTypeName: "General",
    tickets: 1,
    unitPrice: 19.99,
    totalPrice: 19.99,
    bookedAt: now,
    status: "confirmed",
  });

  await assert.rejects(
    service.cancelBooking(otherUserId, bookingId),
    { statusCode: 404 },
  );
  assert.equal(stub.getEvent(event._id).ticketTypes[0].sold, 1);
});

test("rejects bookings after the deadline and cancellations after event start", async () => {
  const event = createEvent({
    registrationDeadline: new Date(now.getTime() - 1000),
  });
  const { service, stub } = createService(event);
  await assert.rejects(
    service.bookTickets(userId, String(event._id), {
      tickets: 1,
      attendees: [eligibleAttendee],
    }),
    { statusCode: 409 },
  );

  const startedEvent = createEvent({
    startsAt: new Date(now.getTime() - 1000),
    endsAt: new Date(now.getTime() + 60_000),
  });
  startedEvent.ticketTypes[0].sold = 1;
  const startedStub = createBookingModelStub([startedEvent]);
  const startedService = createBookingService({
    BookingModel: startedStub.BookingModel,
    EventModel: startedStub.EventModel,
    startSession: startedStub.startSession,
    clock: () => now,
  });
  const bookingId = startedStub.seedBooking({
    userId,
    eventId: startedEvent._id,
    ticketTypeId: startedEvent.ticketTypes[0]._id,
    ticketTypeName: "General",
    tickets: 1,
    unitPrice: 19.99,
    totalPrice: 19.99,
    bookedAt: now,
    status: "confirmed",
  });

  await assert.rejects(
    startedService.cancelBooking(userId, bookingId),
    { statusCode: 409 },
  );
  await assert.rejects(
    startedService.bookTickets(userId, String(startedEvent._id), {
      tickets: 1,
      attendees: [eligibleAttendee],
    }),
    { statusCode: 409 },
  );
  assert.equal(stub.getEvent(event._id).ticketTypes[0].sold, 0);
});

test("enforces event age restrictions before changing ticket inventory", async () => {
  const event = createEvent({ ageRestriction: { minAge: 18, maxAge: 65 } });
  const { service, stub } = createService(event);

  await assert.rejects(
    service.bookTickets(userId, String(event._id), {
      tickets: 1,
      attendees: [{ name: "Underage Guest", age: 17 }],
    }),
    { statusCode: 400 },
  );
  assert.equal(stub.getEvent(event._id).ticketTypes[0].sold, 0);
  assert.equal(stub.getBookings().length, 0);
});

test("lists the authenticated user's bookings", async () => {
  const event = createEvent();
  const { service, stub } = createService(event);
  stub.seedBooking({
    userId,
    eventId: event._id,
    ticketTypeId: event.ticketTypes[0]._id,
    ticketTypeName: "General",
    tickets: 2,
    unitPrice: 19.99,
    totalPrice: 39.98,
    bookedAt: now,
    status: "confirmed",
  });
  stub.seedBooking({
    userId: otherUserId,
    eventId: event._id,
    ticketTypeId: event.ticketTypes[0]._id,
    ticketTypeName: "General",
    tickets: 1,
    unitPrice: 19.99,
    totalPrice: 19.99,
    bookedAt: now,
    status: "confirmed",
  });

  const bookings = await service.listMyBookings(userId);
  assert.equal(bookings.length, 1);
  assert.equal(bookings[0].userId, userId);
});

test("lists all bookings for administrators with attendee details and filters", async () => {
  const event = createEvent();
  const { service, stub } = createService(event);
  stub.seedBooking({
    userId,
    eventId: event._id,
    ticketTypeId: event.ticketTypes[0]._id,
    ticketTypeName: "General",
    tickets: 1,
    attendees: [eligibleAttendee],
    unitPrice: 19.99,
    totalPrice: 19.99,
    bookedAt: now,
    status: "confirmed",
  });
  stub.seedBooking({
    userId: otherUserId,
    eventId: event._id,
    ticketTypeId: event.ticketTypes[0]._id,
    ticketTypeName: "General",
    tickets: 1,
    attendees: [{ name: "Sam User", age: 28 }],
    unitPrice: 19.99,
    totalPrice: 19.99,
    bookedAt: now,
    status: "cancelled",
  });

  const result = await service.listAdminBookings({ status: "confirmed" });
  assert.equal(result.bookings.length, 1);
  assert.equal(result.bookings[0].userId, userId);
  assert.deepEqual(result.bookings[0].attendees, [eligibleAttendee]);
  assert.equal(result.pagination.total, 1);
});

test("administrators can cancel a booking and restore inventory", async () => {
  const event = createEvent();
  event.ticketTypes[0].sold = 1;
  const { service, stub } = createService(event);
  const bookingId = stub.seedBooking({
    userId,
    eventId: event._id,
    ticketTypeId: event.ticketTypes[0]._id,
    ticketTypeName: "General",
    tickets: 1,
    attendees: [eligibleAttendee],
    unitPrice: 19.99,
    totalPrice: 19.99,
    bookedAt: now,
    status: "confirmed",
  });

  const cancelled = await service.cancelBookingAsAdmin(bookingId);
  assert.equal(cancelled.status, "cancelled");
  assert.equal(stub.getEvent(event._id).ticketTypes[0].sold, 0);
});
