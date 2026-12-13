const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const errorMiddleware = require("../../src/middleware/error.middleware");
const {
  createRequireAuth,
  requirePermission,
} = require("../../src/middleware/requireAuth");
const { PERMISSIONS } = require("../../src/config/adminPermissions");

const jwtSecret = "database-authoritative-permissions-test-secret";
const adminId = new mongoose.Types.ObjectId().toString();
const userId = new mongoose.Types.ObjectId().toString();
const users = new Map([
  [
    adminId,
    {
      _id: adminId,
      role: "admin",
      sessionVersion: 0,
    },
  ],
  [
    userId,
    {
      _id: userId,
      role: "user",
      sessionVersion: 0,
    },
  ],
]);
const UserModel = {
  findById(id) {
    return { select: async () => users.get(String(id)) ?? null };
  },
};
let server;
let baseUrl;

function tokenFor(id, role = "user", sessionVersion = 0) {
  return jwt.sign({ sub: id, role, sessionVersion }, jwtSecret);
}

before(async () => {
  const app = express();
  app.get(
    "/events",
    createRequireAuth(jwtSecret, { UserModel }),
    requirePermission(PERMISSIONS.EVENTS_MANAGE),
    (req, res) => res.status(200).json({ success: true }),
  );
  app.use(errorMiddleware);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (!server) return;
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("uses the database role instead of JWT role claims", async () => {
  const managerResponse = await fetch(`${baseUrl}/events`, {
    headers: { authorization: `Bearer ${tokenFor(adminId, "user")}` },
  });
  assert.equal(managerResponse.status, 200);

  const forgedAdminResponse = await fetch(`${baseUrl}/events`, {
    headers: { authorization: `Bearer ${tokenFor(userId, "admin")}` },
  });
  assert.equal(forgedAdminResponse.status, 403);
});

test("role changes and session revocation apply immediately", async () => {
  users.get(adminId).role = "user";
  const suspendedResponse = await fetch(`${baseUrl}/events`, {
    headers: { authorization: `Bearer ${tokenFor(adminId, "admin")}` },
  });
  assert.equal(suspendedResponse.status, 403);

  users.get(adminId).role = "admin";
  users.get(adminId).sessionVersion = 1;
  const revokedResponse = await fetch(`${baseUrl}/events`, {
    headers: { authorization: `Bearer ${tokenFor(adminId, "admin", 0)}` },
  });
  assert.equal(revokedResponse.status, 401);
});
