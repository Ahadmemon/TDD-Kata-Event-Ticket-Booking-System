const assert = require("node:assert/strict");
const { test } = require("node:test");
const { validateBookTickets } = require("../../src/validators/bookingValidator");

test("validates ticket counts and optional ticket type selection", () => {
  assert.deepEqual(
    validateBookTickets({ tickets: 2, ticketTypeId: "ticket-type-id" }),
    { tickets: 2, ticketTypeId: "ticket-type-id" },
  );
  assert.deepEqual(validateBookTickets({ tickets: 1 }), {
    tickets: 1,
    ticketTypeId: undefined,
  });
});

test("rejects fractional, zero, excessive, and malformed ticket requests", () => {
  for (const body of [
    { tickets: 0 },
    { tickets: 1.5 },
    { tickets: 100_001 },
    { tickets: "2" },
    [],
    null,
  ]) {
    assert.throws(() => validateBookTickets(body), { statusCode: 400 });
  }
});
