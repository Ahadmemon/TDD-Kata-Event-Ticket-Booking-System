const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createApp } = require("../../src/app");

let server;
let baseUrl;

before(async () => {
  const app = createApp({
    UserModel: {},
    jwtSecret: "test-secret-for-rate-limit",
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

test("returns a standardized 429 after too many authentication requests", async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });

    assert.equal(response.status, 400);
  }

  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  const body = await response.json();

  assert.equal(response.status, 429);
  assert.equal(body.success, false);
  assert.equal(body.message, "Too many authentication requests. Try again later.");
  assert.deepEqual(body.errors, []);
});
