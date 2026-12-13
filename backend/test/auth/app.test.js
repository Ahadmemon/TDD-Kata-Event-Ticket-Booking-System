const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createApp } = require("../../src/app");

let server;
let baseUrl;

before(async () => {
  const app = createApp({
    UserModel: {},
    jwtSecret: "test-secret-for-app-responses",
    corsOrigins: ["https://client.example"],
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

test("returns standardized errors for unknown routes", async () => {
  const response = await fetch(`${baseUrl}/missing`);
  const body = await response.json();

  assert.equal(response.status, 404);
  assert.deepEqual(body, {
    success: false,
    message: "Route not found.",
    errors: [],
  });
});

test("rejects cross-origin requests that are not configured", async () => {
  const response = await fetch(`${baseUrl}/missing`, {
    headers: { origin: "https://untrusted.example" },
  });
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.equal(body.success, false);
  assert.equal(body.message, "Origin is not allowed.");
});

test("allows a configured frontend origin", async () => {
  const response = await fetch(`${baseUrl}/missing`, {
    headers: { origin: "https://client.example" },
  });

  assert.equal(response.status, 404);
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    "https://client.example",
  );
});
