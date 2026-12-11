const assert = require("node:assert/strict");
const { test } = require("node:test");
const { startServer } = require("../../src/server");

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
