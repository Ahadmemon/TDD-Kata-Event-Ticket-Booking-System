const assert = require("node:assert/strict");
const { test } = require("node:test");
const { validateBookTickets } = require("../../src/validators/bookingValidator");

test("validates ticket counts and optional ticket type selection", () => {
  assert.deepEqual(
    validateBookTickets({
      tickets: 2,
      ticketTypeId: "ticket-type-id",
      attendees: [
        { name: "Alex User", age: 30 },
        { name: "Sam User", age: 28 },
      ],
    }),
    {
      tickets: 2,
      ticketTypeId: "ticket-type-id",
      attendees: [
        { name: "Alex User", age: 30 },
        { name: "Sam User", age: 28 },
      ],
    },
  );
  assert.deepEqual(
    validateBookTickets({
      tickets: 1,
      attendees: [{ name: "Alex User", age: 30 }],
    }),
    {
    tickets: 1,
    ticketTypeId: undefined,
      attendees: [{ name: "Alex User", age: 30 }],
    },
  );
});

test("rejects fractional, zero, excessive, and malformed ticket requests", () => {
  for (const body of [
    { tickets: 0 },
    { tickets: 1.5 },
    { tickets: 100_001 },
    { tickets: "2" },
    { tickets: 1, attendees: [] },
    { tickets: 1, attendees: [{ name: " ", age: 30 }] },
    { tickets: 1, attendees: [{ name: "Alex", age: 121 }] },
    { tickets: 1, attendees: [{ name: "Alex", age: 20.5 }] },
    [],
    null,
  ]) {
    assert.throws(() => validateBookTickets(body), { statusCode: 400 });
  }
});
