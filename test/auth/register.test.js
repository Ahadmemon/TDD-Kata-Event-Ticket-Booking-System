const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createApp } = require("../../src/app");

const users = [];
const UserModel = {
  async findOne(query) {
    return users.find((user) => user.email === query.email) ?? null;
  },
  async create(user) {
    const savedUser = { id: String(users.length + 1), ...user };
    users.push(savedUser);
    return savedUser;
  },
};

let server;
let baseUrl;

before(async () => {
  const app = createApp({ UserModel, jwtSecret: "test-secret-for-registration" });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("registers a user and returns a token without exposing the password", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "correct-horse-battery",
    }),
  });
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(body.user.email, "ada@example.com");
  assert.equal(body.user.name, "Ada Lovelace");
  assert.equal(body.user.role, "user");
  assert.equal(typeof body.token, "string");
  assert.notEqual(users[0].password, "correct-horse-battery");
  assert.equal("password" in body.user, false);
});

test("rejects an email that is already registered", async () => {
  users.length = 0;
  users.push({
    id: "existing-user",
    email: "ada@example.com",
  });

  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "correct-horse-battery",
    }),
  });
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.message, "An account with this email already exists.");
  assert.equal(users.length, 1);
});

test("rejects invalid registration details without creating a user", async () => {
  users.length = 0;

  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: " ", email: "not-an-email", password: "short" }),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.match(body.message, /valid email/);
  assert.equal(users.length, 0);
});

test("returns a client error for malformed JSON", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{invalid-json",
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.message, "Invalid JSON request body.");
});

test("returns a validation error when the request body is missing", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.match(body.message, /Name/);
});

test("returns a validation error when the JSON body is null", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "null",
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.message, "Invalid JSON request body.");
});
