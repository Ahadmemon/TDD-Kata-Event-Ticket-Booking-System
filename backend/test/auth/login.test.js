const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const { createApp } = require("../../src/app");

const jwtSecret = "test-secret-for-login";
const password = "correct-horse-battery";
let savedUser;
let server;
let baseUrl;

const UserModel = {
  findOne({ email }) {
    const user = savedUser?.email === email ? savedUser : null;
    return {
      select: async () => user,
      then: (resolve, reject) => Promise.resolve(user).then(resolve, reject),
    };
  },
};

before(async () => {
  savedUser = {
    id: "42",
    name: "Ada Lovelace",
    email: "ada@example.com",
    password: await bcrypt.hash(password, 4),
    role: "user",
  };
  const app = createApp({ UserModel, jwtSecret });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("logs in a user with valid credentials and returns a JWT", async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "ADA@example.com", password }),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.message, "Login successful.");
  assert.equal(body.data.user.id, "42");
  assert.equal(body.data.user.email, savedUser.email);
  assert.equal("password" in body.data.user, false);
  assert.equal(jwt.verify(body.data.token, jwtSecret).sub, "42");
});

test("rejects incorrect credentials with a generic unauthorized response", async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: savedUser.email, password: "wrong-password" }),
  });
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.success, false);
  assert.equal(body.message, "Invalid email or password.");
  assert.deepEqual(body.errors, []);
});

test("refuses login for suspended or incomplete accounts", async () => {
  for (const status of ["suspended", "pending"]) {
    savedUser.status = status;
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: savedUser.email, password }),
    });
    const body = await response.json();

    assert.equal(response.status, 403);
    assert.equal(body.message, "This account is not active.");
  }
  delete savedUser.status;
});
