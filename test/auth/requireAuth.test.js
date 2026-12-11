const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const { createRequireAuth } = require("../../src/middleware/requireAuth");

const jwtSecret = "test-secret-for-middleware";
let server;
let baseUrl;

before(async () => {
  const app = express();
  app.get("/protected", createRequireAuth(jwtSecret), (req, res) => {
    res.status(200).json({ userId: req.auth.userId });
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

test("rejects a protected request when no bearer token is supplied", async () => {
  const response = await fetch(`${baseUrl}/protected`);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.message, "Authentication required.");
});

test("accepts a valid token and exposes its subject to the protected route", async () => {
  const token = jwt.sign({ sub: "user-42", role: "user" }, jwtSecret);
  const response = await fetch(`${baseUrl}/protected`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.userId, "user-42");
});

test("rejects a token signed with a different secret", async () => {
  const token = jwt.sign({ sub: "user-42" }, "different-secret");
  const response = await fetch(`${baseUrl}/protected`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.message, "Invalid or expired token.");
});
