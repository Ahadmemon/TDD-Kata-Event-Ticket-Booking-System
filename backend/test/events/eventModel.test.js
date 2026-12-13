const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const EventModel = require("../../src/models/Event");

function getModelInput(overrides = {}) {
  const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return {
    eventCode: "MODEL-TEST",
    title: "Model validation event",
    category: "technology",
    startsAt,
    endsAt: new Date(startsAt.getTime() + 60 * 60 * 1000),
    registrationDeadline: new Date(startsAt.getTime() - 60 * 60 * 1000),
    venue: { name: "Central Hall" },
    capacity: 10,
    ticketTypes: [{ name: "General", price: 19.99, capacity: 10 }],
    createdBy: new mongoose.Types.ObjectId(),
    ...overrides,
  };
}

test("accepts a valid event document with default booking limits", async () => {
  const event = new EventModel(getModelInput());
  await event.validate();

  assert.deepEqual(event.bookingLimits.toObject(), {
    minPerOrder: 1,
    maxPerOrder: 10,
    maxPerUser: 10,
  });
  assert.equal(event.ticketTypes[0].sold, 0);
});

test("rejects ticket capacities that do not add up to event capacity", async () => {
  const event = new EventModel(
    getModelInput({
      capacity: 11,
    }),
  );

  await assert.rejects(event.validate(), /Ticket type capacities must add up/);
});

test("rejects invalid date order and sold counts beyond capacity", async () => {
  const input = getModelInput();
  input.ticketTypes[0].sold = 11;
  input.ticketTypes[0].capacity = 10;
  input.endsAt = new Date(input.startsAt.getTime() - 60 * 60 * 1000);
  const event = new EventModel(input);

  await assert.rejects(event.validate());
});

test("rejects non-integer booking limits and non-HTTP event images", async () => {
  const event = new EventModel(
    getModelInput({
      images: ["javascript:alert(1)"],
      bookingLimits: {
        minPerOrder: 1,
        maxPerOrder: 2.5,
        maxPerUser: 5,
      },
    }),
  );

  await assert.rejects(event.validate());
});

test("reports a missing ticket type name as a Mongoose validation error", async () => {
  const event = new EventModel(
    getModelInput({
      ticketTypes: [{ price: 10, capacity: 10 }],
    }),
  );

  await assert.rejects(event.validate(), mongoose.Error.ValidationError);
});

test("validates optional event currency using ISO 4217", async () => {
  const valid = new EventModel(getModelInput({ currency: "INR" }));
  await valid.validate();

  const invalid = new EventModel(getModelInput({ currency: "ZZZ" }));
  await assert.rejects(invalid.validate(), /ISO 4217/);
});
