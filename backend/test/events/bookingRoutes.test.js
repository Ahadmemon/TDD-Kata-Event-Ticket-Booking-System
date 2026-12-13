const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { createApp } = require("../../src/app");
const { createBookingModelStub } = require("../../test-support/bookingModelStub");
const { createUserModelStub } = require("../../test-support/userModelStub");

const jwtSecret = "booking-routes-test-secret";
const userId = new mongoose.Types.ObjectId().toString();
const now = new Date();
const startsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
const event = {
  _id: new mongoose.Types.ObjectId(),
  eventCode: "ROUTE-TEST",
  title: "Booking route test",
  status: "published",
  startsAt,
  endsAt: new Date(startsAt.getTime() + 3_600_000),
  registrationDeadline: new Date(startsAt.getTime() - 3_600_000),
  venue: { name: "Test Venue", city: "London" },
  images: [],
  capacity: 20,
  bookingLimits: { minPerOrder: 1, maxPerOrder: 4, maxPerUser: 6 },
  ticketTypes: [
    {
      _id: new mongoose.Types.ObjectId(),
      name: "General",
      price: 30,
      capacity: 20,
      sold: 0,
    },
  ],
};
const models = createBookingModelStub([event]);
const userModelStub = createUserModelStub([
  { _id: userId, role: "user", sessionVersion: 0 },
]);
const notificationDocuments = new Map();
const notificationModelStub = {
  async create(documents) {
    return documents.map((document) => {
      const saved = { ...document, _id: new mongoose.Types.ObjectId() };
      notificationDocuments.set(String(saved._id), saved);
      return saved;
    });
  },
  async findById(id) {
    return notificationDocuments.get(String(id)) ?? null;
  },
  async updateOne(filter, update) {
    const notification = notificationDocuments.get(String(filter._id));
    if (notification) Object.assign(notification, update.$set);
    return { modifiedCount: notification ? 1 : 0 };
  },
};
let server;
let baseUrl;

async function request(path, { method = "GET", token, body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, body: await response.json() };
}

before(async () => {
  const app = createApp({
    UserModel: userModelStub,
    EventModel: models.EventModel,
    BookingModel: models.BookingModel,
    NotificationModel: notificationModelStub,
    startBookingSession: models.startSession,
    emailService: {
      async sendEmailVerification() {},
      async sendNotificationEmail() {},
    },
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

test("booking APIs require authentication and complete the client workflow", async () => {
  const eventId = String(event._id);
  const unauthenticated = await request(`/api/events/${eventId}/book`, {
    method: "POST",
    body: { tickets: 2 },
  });
  assert.equal(unauthenticated.response.status, 401);

  const unauthenticatedHistory = await request("/api/bookings/me");
  assert.equal(unauthenticatedHistory.response.status, 401);

  const unauthenticatedCancellation = await request(
    `/api/bookings/${new mongoose.Types.ObjectId()}/cancel`,
    { method: "POST" },
  );
  assert.equal(unauthenticatedCancellation.response.status, 401);

  const token = jwt.sign({ sub: userId, role: "user" }, jwtSecret);
  const created = await request(`/api/events/${eventId}/book`, {
    method: "POST",
    token,
    body: {
      tickets: 2,
      attendees: [
        { name: "Alex Client", age: 30 },
        { name: "Sam Client", age: 28 },
      ],
    },
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.data.booking.totalPrice, 60);
  assert.equal(created.body.data.booking.status, "confirmed");

  const history = await request("/api/bookings/me", { token });
  assert.equal(history.response.status, 200);
  assert.equal(history.body.data.bookings.length, 1);
  assert.equal(history.body.data.bookings[0].eventId, eventId);

  const bookingId = created.body.data.booking.id;
  const cancelled = await request(`/api/bookings/${bookingId}/cancel`, {
    method: "POST",
    token,
  });
  assert.equal(cancelled.response.status, 200);
  assert.equal(cancelled.body.data.booking.status, "cancelled");
  assert.equal(models.getEvent(eventId).ticketTypes[0].sold, 0);
});
