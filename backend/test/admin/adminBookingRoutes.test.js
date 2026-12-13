const assert = require("node:assert/strict");
const express = require("express");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const errorMiddleware = require("../../src/middleware/error.middleware");
const { createAdminBookingRouter } = require("../../src/routes/adminBookingRoutes");
const { createUserModelStub } = require("../../test-support/userModelStub");

const jwtSecret = "admin-booking-routes-test-secret-with-at-least-32-bytes";
const adminId = new mongoose.Types.ObjectId();
const clientId = new mongoose.Types.ObjectId();
const bookingId = new mongoose.Types.ObjectId();
const userModel = createUserModelStub([
  {
    _id: adminId,
    role: "admin",
    status: "active",
    sessionVersion: 0,
  },
  {
    _id: clientId,
    role: "user",
    status: "active",
    sessionVersion: 0,
  },
]);
const listedQueries = [];
const cancelledBookings = [];
const auditEntries = [];
let server;
let baseUrl;

async function request(path, { method = "GET", token } = {}) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const response = await fetch(`${baseUrl}${path}`, { method, headers });
  return { response, body: await response.json() };
}

before(async () => {
  const app = express();
  app.use(
    "/api/admin/bookings",
    createAdminBookingRouter({
      bookingService: {
        async listAdminBookings(query) {
          listedQueries.push(query);
          return {
            bookings: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          };
        },
        async cancelBookingAsAdmin(id) {
          cancelledBookings.push(id);
          return { id, userId: String(clientId), eventId: "event-id" };
        },
      },
      auditLogService: {
        async recordAdminAction(entry) {
          auditEntries.push(entry);
        },
      },
      jwtSecret,
      UserModel: userModel,
    }),
  );
  app.use(errorMiddleware);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("admin booking routes authorize listing and cancellation and audit mutations", async () => {
  const adminToken = jwt.sign(
    { sub: String(adminId), role: "admin", sessionVersion: 0 },
    jwtSecret,
  );
  const clientToken = jwt.sign(
    { sub: String(clientId), role: "user", sessionVersion: 0 },
    jwtSecret,
  );

  assert.equal((await request("/api/admin/bookings")).response.status, 401);
  assert.equal(
    (await request("/api/admin/bookings", { token: clientToken })).response.status,
    403,
  );
  assert.equal(
    (await request(`/api/admin/bookings/${bookingId}/cancel`, {
      method: "POST",
      token: clientToken,
    })).response.status,
    403,
  );

  const listing = await request("/api/admin/bookings?status=confirmed", {
    token: adminToken,
  });
  assert.equal(listing.response.status, 200);
  assert.equal(listedQueries.length, 1);
  assert.equal(listedQueries[0].status, "confirmed");

  const cancellation = await request(`/api/admin/bookings/${bookingId}/cancel`, {
    method: "POST",
    token: adminToken,
  });
  assert.equal(cancellation.response.status, 200);
  assert.deepEqual(cancelledBookings, [String(bookingId)]);
  assert.equal(auditEntries.length, 1);
  assert.equal(auditEntries[0].actorId, String(adminId));
  assert.equal(auditEntries[0].action, "booking.cancelled_by_admin");
});
