const assert = require("node:assert/strict");
const { test } = require("node:test");
const { startServer } = require("../../src/server");
const { getConfig } = require("../../src/config/config");

test("refuses to start with a JWT secret shorter than 32 bytes", async () => {
  const previousJwtSecret = process.env.JWT_SECRET;
  const previousMongoUri = process.env.MONGO_URI;

  process.env.JWT_SECRET = "too-short";
  delete process.env.MONGO_URI;

  try {
    await assert.rejects(startServer(), /at least 32 bytes/);
  } finally {
    if (previousJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousJwtSecret;
    }

    if (previousMongoUri === undefined) {
      delete process.env.MONGO_URI;
    } else {
      process.env.MONGO_URI = previousMongoUri;
    }
  }
});

test("refuses to start without a MongoDB URI", async () => {
  const previousJwtSecret = process.env.JWT_SECRET;
  const previousMongoUri = process.env.MONGO_URI;

  process.env.JWT_SECRET = "a".repeat(32);
  delete process.env.MONGO_URI;

  try {
    await assert.rejects(startServer(), /MONGO_URI must be set/);
  } finally {
    if (previousJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousJwtSecret;
    }

    if (previousMongoUri === undefined) {
      delete process.env.MONGO_URI;
    } else {
      process.env.MONGO_URI = previousMongoUri;
    }
  }
});

test("validates and exposes the configured lifetime password reset limit", () => {
  const config = getConfig({
    JWT_SECRET: "a".repeat(32),
    MONGO_URI: "mongodb://localhost/test",
    MAX_PASSWORD_RESETS: "5",
  });
  assert.equal(config.maxPasswordResets, 5);

  for (const value of ["0", "-1", "1.5", "invalid"]) {
    assert.throws(
      () =>
        getConfig({
          JWT_SECRET: "a".repeat(32),
          MONGO_URI: "mongodb://localhost/test",
          MAX_PASSWORD_RESETS: value,
        }),
      /MAX_PASSWORD_RESETS must be a positive integer/,
    );
  }
});
