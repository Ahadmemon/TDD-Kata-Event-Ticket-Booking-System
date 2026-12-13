const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { createApp } = require("../../src/app");
const { createEventModelStub } = require("../../test-support/eventModelStub");
const { createUserModelStub } = require("../../test-support/userModelStub");

const jwtSecret = "test-secret-for-admin-event-routes";
const adminId = new mongoose.Types.ObjectId().toString();
const userId = new mongoose.Types.ObjectId().toString();
const adminToken = jwt.sign({ sub: adminId, role: "admin" }, jwtSecret);
const userToken = jwt.sign({ sub: userId, role: "user" }, jwtSecret);
const eventModelStub = createEventModelStub();
const auditEntries = [];
const auditLogModelStub = {
  async create(entries) {
    auditEntries.push(...entries);
    return entries;
  },
};
const userModelStub = createUserModelStub([
  {
    _id: adminId,
    role: "admin",
    sessionVersion: 0,
  },
  { _id: userId, role: "user", sessionVersion: 0 },
]);
let server;
let baseUrl;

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
    bookingLimits: { minPerOrder: 1, maxPerOrder: 5, maxPerUser: 10 },
    ...overrides,
  };
}

async function request(path, { method = "GET", token, body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { body: await response.json(), response };
}

before(async () => {
  const app = createApp({
    UserModel: userModelStub,
    EventModel: eventModelStub.EventModel,
    ReviewModel: { async aggregate() { return []; } },
    AdminAuditLogModel: auditLogModelStub,
    jwtSecret,
    corsOrigins: [],
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("admin-only event CRUD, ticket safety, listing, and status workflow", async () => {
  const unauthorized = await request("/api/admin/events");
  assert.equal(unauthorized.response.status, 401);

  const protectedCreate = await request("/api/events", {
    method: "POST",
    body: createValidEvent({ eventCode: "no-auth" }),
  });
  assert.equal(protectedCreate.response.status, 401);

  const forbidden = await request("/api/admin/events", { token: userToken });
  assert.equal(forbidden.response.status, 403);

  const forbiddenCreate = await request("/api/events", {
    method: "POST",
    token: userToken,
    body: createValidEvent({ eventCode: "no-admin" }),
  });
  assert.equal(forbiddenCreate.response.status, 403);

  const created = await request("/api/events", {
    method: "POST",
    token: adminToken,
    body: createValidEvent(),
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.data.event.eventCode, "TECH-2030");
  assert.equal(created.body.data.event.status, "draft");
  assert.equal(created.body.data.event.ticketTypes[0].available, 100);
  assert.equal(created.body.data.event.createdBy, adminId);

  const duplicate = await request("/api/admin/events", {
    method: "POST",
    token: adminToken,
    body: createValidEvent(),
  });
  assert.equal(duplicate.response.status, 409);

  const eventId = created.body.data.event.id;
  const ticketTypeId = created.body.data.event.ticketTypes[0].id;
  eventModelStub.setSold(eventId, ticketTypeId, 7);

  const capacityConflict = await request(`/api/admin/events/${eventId}`, {
    method: "PATCH",
    token: adminToken,
    body: {
      capacity: 6,
      ticketTypes: [
        { id: ticketTypeId, name: "General", price: 25.5, capacity: 6 },
      ],
    },
  });
  assert.equal(capacityConflict.response.status, 409);

  const updated = await request(`/api/admin/events/${eventId}`, {
    method: "PATCH",
    token: adminToken,
    body: {
      title: "Updated Technology Summit",
      capacity: 120,
      ticketTypes: [
        { id: ticketTypeId, name: "General", price: 35, capacity: 120 },
      ],
    },
  });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.body.data.event.title, "Updated Technology Summit");
  assert.equal(updated.body.data.event.ticketTypes[0].sold, 7);
  assert.equal(updated.body.data.event.ticketTypes[0].available, 113);
  assert.equal(updated.body.data.event.ticketTypes[0].price, 35);

  const published = await request(`/api/admin/events/${eventId}/status`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "published" },
  });
  assert.equal(published.response.status, 200);
  assert.equal(published.body.data.event.status, "published");

  const invalidTransition = await request(`/api/admin/events/${eventId}/status`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "draft" },
  });
  assert.equal(invalidTransition.response.status, 409);

  const prematureCompletion = await request(
    `/api/admin/events/${eventId}/status`,
    {
      method: "PATCH",
      token: adminToken,
      body: { status: "completed" },
    },
  );
  assert.equal(prematureCompletion.response.status, 409);

  const invalidStatus = await request(`/api/admin/events/${eventId}/status`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "active" },
  });
  assert.equal(invalidStatus.response.status, 400);

  const genericStatusUpdate = await request(`/api/admin/events/${eventId}`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "cancelled" },
  });
  assert.equal(genericStatusUpdate.response.status, 400);

  const detail = await request(`/api/admin/events/${eventId}`, {
    token: adminToken,
  });
  assert.equal(detail.response.status, 200);
  assert.equal(detail.body.data.event.id, eventId);

  const publicDetail = await request(`/api/events/${eventId}`);
  assert.equal(publicDetail.response.status, 200);
  assert.equal(publicDetail.body.data.event.id, eventId);

  const publicListing = await request("/api/events?category=technology");
  assert.equal(publicListing.response.status, 200);
  const publicPipeline = eventModelStub.getLatestAggregatePipeline();
  const publicMatches = publicPipeline
    .filter((stage) => stage.$match)
    .map((stage) => stage.$match);
  assert.ok(publicMatches.some((match) => match.status === "published"));
  assert.ok(
    publicMatches.some(
      (match) => match.startsAt?.$gt instanceof Date,
    ),
  );

  const publicSearch = await request(
    "/api/events/search?search=technology&venue=London",
  );
  assert.equal(publicSearch.response.status, 200);
  const searchPipeline = eventModelStub.getLatestAggregatePipeline();
  const searchMatch = searchPipeline.find((stage) => stage.$match).$match;
  assert.ok(searchMatch.$text);
  assert.ok(searchMatch.$or);

  const listed = await request(
    "/api/admin/events?status=published&category=Technology&search=Technology&venue=London&minPrice=20&maxPrice=50&currency=USD&sortBy=price&sortOrder=desc&page=1&limit=5",
    { token: adminToken },
  );
  assert.equal(listed.response.status, 200);
  assert.equal(listed.body.data.events.length, 1);
  assert.deepEqual(listed.body.data.pagination, {
    page: 1,
    limit: 5,
    total: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const pipeline = eventModelStub.getLatestAggregatePipeline();
  const match = pipeline.find((stage) => stage.$match).$match;
  assert.equal(match.status, "published");
  assert.equal(match.category, "technology");
  assert.deepEqual(match.ticketTypes, {
    $elemMatch: { price: { $gte: 20, $lte: 50 } },
  });
  assert.ok(match.$text);
  assert.ok(
    match.$or ||
      match.$and?.some((clause) =>
        clause.$or?.some((condition) => condition["venue.city"] instanceof RegExp),
      ),
  );
  const dataStages = pipeline.find((stage) => stage.$facet).$facet.data;
  assert.deepEqual(dataStages[0], { $sort: { lowestPrice: -1, _id: 1 } });
  assert.deepEqual(dataStages[1], { $skip: 0 });
  assert.deepEqual(dataStages[2], { $limit: 5 });

  const addedSeats = await request(`/api/events/${eventId}/add-seats`, {
    method: "POST",
    token: adminToken,
    body: { seats: 10 },
  });
  assert.equal(addedSeats.response.status, 200);
  assert.equal(addedSeats.body.data.event.capacity, 130);
  assert.equal(addedSeats.body.data.event.ticketTypes[0].capacity, 130);
  assert.equal(addedSeats.body.data.event.ticketTypes[0].available, 123);

  const invalidListing = await request("/api/admin/events?limit=500", {
    token: adminToken,
  });
  assert.equal(invalidListing.response.status, 400);

  const deleteSoldEvent = await request(`/api/admin/events/${eventId}`, {
    method: "DELETE",
    token: adminToken,
  });
  assert.equal(deleteSoldEvent.response.status, 409);

  const secondEvent = await request("/api/admin/events", {
    method: "POST",
    token: adminToken,
    body: createValidEvent({
      eventCode: "tech-delete",
      title: "Draft to delete",
      registrationDeadline: new Date(Date.now() - 60_000).toISOString(),
    }),
  });
  const closedRegistration = await request(
    `/api/admin/events/${secondEvent.body.data.event.id}/status`,
    {
      method: "PATCH",
      token: adminToken,
      body: { status: "published" },
    },
  );
  assert.equal(closedRegistration.response.status, 409);

  const deleted = await request(
    `/api/admin/events/${secondEvent.body.data.event.id}`,
    { method: "DELETE", token: adminToken },
  );
  assert.equal(deleted.response.status, 200);

  const missing = await request(
    `/api/admin/events/${secondEvent.body.data.event.id}`,
    { token: adminToken },
  );
  assert.equal(missing.response.status, 404);
});
