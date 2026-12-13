const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createEventMatch } = require("../../src/services/eventService");
const { validateEventListQuery } = require("../../src/validators/eventValidator");

test("keeps price filters scoped to a single currency while including legacy USD events", () => {
  const query = validateEventListQuery({
    currency: "USD",
    minPrice: "5",
    maxPrice: "20",
    venue: "London",
  });
  const match = createEventMatch(query);

  assert.equal(match.ticketTypes.$elemMatch.price.$gte, 5);
  assert.equal(match.ticketTypes.$elemMatch.price.$lte, 20);
  assert.equal(match.$and.length, 2);
  assert.ok(
    match.$and.some((clause) =>
      clause.$or.some((condition) => condition.currency?.$exists === false),
    ),
  );
});

test("rejects price sorting without an explicit currency", () => {
  assert.throws(
    () => validateEventListQuery({ sortBy: "price" }),
    /Currency is required/,
  );
});
