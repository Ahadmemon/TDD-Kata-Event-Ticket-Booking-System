const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const errorMiddleware = require("../../src/middleware/error.middleware");
const { createRequireAuth, requireRole } = require("../../src/middleware/requireAuth");

const jwtSecret = "test-secret-for-roles";
let server;
let baseUrl;

before(async () => {
  const app = express();
  app.get(
    "/admin",
    createRequireAuth(jwtSecret),
    requireRole("admin"),
    (req, res) =>
      res.status(200).json({
        success: true,
        message: "Admin access granted.",
        data: {},
      }),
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

test("allows admins and denies authenticated non-admin users", async () => {
  const userToken = jwt.sign({ sub: "user-1", role: "user" }, jwtSecret);
  const userResponse = await fetch(`${baseUrl}/admin`, {
    headers: { authorization: `Bearer ${userToken}` },
  });
  const userBody = await userResponse.json();

  assert.equal(userResponse.status, 403);
  assert.equal(userBody.success, false);
  assert.equal(userBody.message, "Insufficient permissions.");
  assert.deepEqual(userBody.errors, []);

  const adminToken = jwt.sign({ sub: "admin-1", role: "admin" }, jwtSecret);
  const adminResponse = await fetch(`${baseUrl}/admin`, {
    headers: { authorization: `Bearer ${adminToken}` },
  });

  assert.equal(adminResponse.status, 200);
});
