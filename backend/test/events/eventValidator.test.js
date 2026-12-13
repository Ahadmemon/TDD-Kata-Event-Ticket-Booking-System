const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  validateCreateEvent,
  validateEventListQuery,
  validateSeatAddition,
  validateUpdateEvent,
} = require("../../src/validators/eventValidator");

function createValidEvent(overrides = {}) {
  const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60 * 1000);
  const registrationDeadline = new Date(startsAt.getTime() - 60 * 60 * 1000);

  return {
    eventCode: "tech-2030",
    title: "Technology Summit",
    description: "A conference about technology.",
    category: "Technology",
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    registrationDeadline: registrationDeadline.toISOString(),
    venue: {
      name: "Central Hall",
      address: "10 Main Street",
      city: "London",
      country: "United Kingdom",
    },
    images: ["https://example.com/event.jpg"],
    capacity: 100,
    ticketTypes: [{ name: "General", price: 25.5, capacity: 100 }],
    ...overrides,
  };
}

test("normalizes event input and initializes ticket availability", () => {
  const event = validateCreateEvent(createValidEvent());

  assert.equal(event.eventCode, "TECH-2030");
  assert.equal(event.category, "technology");
  assert.equal(event.currency, "INR");
  assert.equal(event.status, "draft");
  assert.equal(event.ticketTypes[0].sold, 0);
  assert.deepEqual(event.bookingLimits, {
    minPerOrder: 1,
    maxPerOrder: 10,
    maxPerUser: 10,
  });
});

test("rejects event capacity that differs from ticket type capacity", () => {
  assert.throws(
    () =>
      validateCreateEvent(
        createValidEvent({
          ticketTypes: [{ name: "General", price: 25.5, capacity: 99 }],
        }),
      ),
    { statusCode: 400 },
  );
});

test("validates and preserves optional minimum and maximum age restrictions", () => {
  const event = validateCreateEvent(
    createValidEvent({ ageRestriction: { minAge: 18, maxAge: 80 } }),
  );
  assert.deepEqual(event.ageRestriction, { minAge: 18, maxAge: 80 });

  const updated = validateUpdateEvent({ title: "Updated title" }, event);
  assert.deepEqual(updated.ageRestriction, { minAge: 18, maxAge: 80 });

  for (const ageRestriction of [
    { minAge: -1 },
    { minAge: 18, maxAge: 17 },
    { minAge: 121 },
    { maxAge: 121 },
  ]) {
    assert.throws(
      () => validateCreateEvent(createValidEvent({ ageRestriction })),
      { statusCode: 400 },
    );
  }
});

test("rejects deadlines after the event starts and end times before start times", () => {
  const event = createValidEvent();
  const startsAt = new Date(event.startsAt);

  assert.throws(
    () =>
      validateCreateEvent({
        ...event,
        registrationDeadline: new Date(startsAt.getTime() + 60_000).toISOString(),
      }),
    { statusCode: 400 },
  );
  assert.throws(
    () =>
      validateCreateEvent({
        ...event,
        endsAt: new Date(startsAt.getTime() - 60_000).toISOString(),
      }),
    { statusCode: 400 },
  );
});

test("preserves sold tickets when ticket types are edited", () => {
  const current = {
    ...validateCreateEvent(createValidEvent()),
    _id: "event-id",
    ticketTypes: [
      {
        _id: "ticket-type-id",
        name: "General",
        price: 25.5,
        capacity: 100,
        sold: 7,
      },
    ],
  };
  const updated = validateUpdateEvent(
    {
      capacity: 120,
      ticketTypes: [
        {
          id: "ticket-type-id",
          name: "General",
          price: 30,
          capacity: 120,
          sold: 0,
        },
      ],
    },
    current,
  );

  assert.equal(updated.ticketTypes[0].sold, 7);
  assert.equal(updated.ticketTypes[0].price, 30);
});

test("rejects reducing a ticket type below its sold count", () => {
  const current = {
    ...validateCreateEvent(createValidEvent()),
    _id: "event-id",
    ticketTypes: [
      {
        _id: "ticket-type-id",
        name: "General",
        price: 25.5,
        capacity: 100,
        sold: 7,
      },
    ],
  };

  assert.throws(
    () =>
      validateUpdateEvent(
        {
          capacity: 6,
          ticketTypes: [
            {
              id: "ticket-type-id",
              name: "General",
              price: 25.5,
              capacity: 6,
            },
          ],
        },
        current,
      ),
    { statusCode: 409 },
  );
});

test("parses bounded event listing filters and pagination", () => {
  const query = validateEventListQuery({
    page: "2",
    limit: "10",
    search: "technology",
    venue: "London",
    status: "published",
    category: "Technology",
    sortBy: "price",
    sortOrder: "desc",
    currency: "USD",
    minPrice: "10",
    maxPrice: "50",
  });

  assert.equal(query.page, 2);
  assert.equal(query.limit, 10);
  assert.equal(query.search, "technology");
  assert.equal(query.venue, "London");
  assert.equal(query.status, "published");
  assert.equal(query.category, "technology");
  assert.equal(query.sortBy, "price");
  assert.equal(query.sortOrder, "desc");
  assert.equal(query.currency, "USD");
  assert.equal(query.minPrice, 10);
  assert.equal(query.maxPrice, 50);
});

test("rejects invalid listing ranges and out-of-range pagination", () => {
  assert.throws(
    () => validateEventListQuery({ minPrice: "50", maxPrice: "10" }),
    { statusCode: 400 },
  );
  assert.throws(
    () => validateEventListQuery({ minPrice: "10" }),
    /Currency is required/,
  );
  assert.throws(
    () => validateEventListQuery({ page: "0", limit: "500" }),
    { statusCode: 400 },
  );
});

test("supports validated ISO currencies and preserves the existing event currency on edits", () => {
  const event = validateCreateEvent(createValidEvent({ currency: "eur" }));
  assert.equal(event.currency, "EUR");

  assert.throws(
    () => validateCreateEvent(createValidEvent({ currency: "ZZZ" })),
    /ISO 4217/,
  );

  const updated = validateUpdateEvent({ title: "Updated title" }, event);
  assert.equal(updated.currency, "EUR");
});

test("rejects invalid booking limit updates instead of silently preserving defaults", () => {
  const current = {
    ...validateCreateEvent(createValidEvent()),
    _id: "event-id",
  };

  assert.throws(
    () => validateUpdateEvent({ bookingLimits: null }, current),
    { statusCode: 400 },
  );
  assert.throws(
    () =>
      validateCreateEvent(
        createValidEvent({
          bookingLimits: {
            minPerOrder: 3,
            maxPerOrder: 2,
            maxPerUser: 5,
          },
        }),
      ),
    { statusCode: 400 },
  );
});

test("validates admin seat additions", () => {
  assert.deepEqual(validateSeatAddition({ seats: 50 }), {
    seats: 50,
    ticketTypeId: undefined,
  });
  assert.throws(() => validateSeatAddition({ seats: 0 }), { statusCode: 400 });
  assert.throws(
    () => validateSeatAddition({ seats: 5, ticketTypeId: 42 }),
    { statusCode: 400 },
  );
});
