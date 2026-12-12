const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const BookingModel = require("../../src/models/Booking");

function createBooking(overrides = {}) {
  return new BookingModel({
    userId: new mongoose.Types.ObjectId(),
    eventId: new mongoose.Types.ObjectId(),
    ticketTypeId: new mongoose.Types.ObjectId(),
    ticketTypeName: "General",
    tickets: 2,
    unitPrice: 19.99,
    totalPrice: 39.98,
    bookedAt: new Date(),
    ...overrides,
  });
}

test("validates a booking snapshot and defaults its status to confirmed", async () => {
  const booking = createBooking();
  await booking.validate();

  assert.equal(booking.status, "confirmed");
  assert.equal(booking.cancelledAt, null);
});

test("rejects fractional tickets and totals inconsistent with the price snapshot", async () => {
  const fractional = createBooking({ tickets: 1.5 });
  await assert.rejects(fractional.validate(), mongoose.Error.ValidationError);

  const mismatchedTotal = createBooking({ totalPrice: 39.97 });
  await assert.rejects(mismatchedTotal.validate(), mongoose.Error.ValidationError);
});
