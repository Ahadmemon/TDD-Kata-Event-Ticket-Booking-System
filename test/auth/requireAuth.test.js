const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const errorMiddleware = require("../../src/middleware/error.middleware");
const { createRequireAuth } = require("../../src/middleware/requireAuth");

const jwtSecret = "test-secret-for-middleware";
let server;
let baseUrl;

before(async () => {
  const app = express();
  app.get("/protected", createRequireAuth(jwtSecret), (req, res) => {
    res.status(200).json({
      success: true,
      message: "Authenticated.",
      data: { userId: req.auth.userId },
    });
  });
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

test("rejects a protected request when no bearer token is supplied", async () => {
  const response = await fetch(`${baseUrl}/protected`);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.success, false);
  assert.equal(body.message, "Authentication required.");
  assert.deepEqual(body.errors, []);
});

test("accepts a valid token and exposes its subject to the protected route", async () => {
  const token = jwt.sign({ sub: "user-42", role: "user" }, jwtSecret);
  const response = await fetch(`${baseUrl}/protected`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.userId, "user-42");
});

test("rejects a token signed with a different secret", async () => {
  const token = jwt.sign({ sub: "user-42" }, "different-secret");
  const response = await fetch(`${baseUrl}/protected`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.success, false);
  assert.equal(body.message, "Invalid or expired token.");
  assert.deepEqual(body.errors, []);
});
