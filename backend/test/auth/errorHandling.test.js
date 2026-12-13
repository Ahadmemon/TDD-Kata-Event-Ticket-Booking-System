const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createApp } = require("../../src/app");

let createError;
let findError;
let server;
let baseUrl;

const UserModel = {
  findOne() {
    const query = Promise.resolve().then(() => {
      if (findError) {
        throw findError;
      }

      return null;
    });

    return {
      select: () => query,
      then: query.then.bind(query),
    };
  },
  async create() {
    if (createError) {
      throw createError;
    }

    throw new Error("Unexpected create call.");
  },
};

before(async () => {
  const app = createApp({
    UserModel,
    jwtSecret: "test-secret-for-error-handling",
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

test("maps a concurrent duplicate-email database error to a conflict", async () => {
  createError = Object.assign(new Error("duplicate key"), {
    code: 11000,
    keyPattern: { email: 1 },
  });

  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "correct-horse-battery",
      termsAccepted: true,
      privacyAccepted: true,
    }),
  });
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.deepEqual(body, {
    success: false,
    message: "An account with this email already exists.",
    errors: [],
  });
});

test("does not expose unexpected database errors to clients", async () => {
  findError = new Error("internal database details");
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "ada@example.com",
        password: "correct-horse-battery",
      }),
    });
    const body = await response.json();

    assert.equal(response.status, 500);
    assert.deepEqual(body, {
      success: false,
      message: "An unexpected error occurred.",
      errors: [],
    });
  } finally {
    console.error = originalConsoleError;
  }
});
