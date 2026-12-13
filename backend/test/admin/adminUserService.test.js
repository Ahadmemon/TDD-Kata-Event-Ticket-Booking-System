const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { createAdminUserService } = require("../../src/services/adminUserService");

function createHarness() {
  const admin = {
    _id: new mongoose.Types.ObjectId(),
    name: "Primary Admin",
    email: "admin@example.com",
    role: "admin",
    status: "active",
    sessionVersion: 0,
    lastLoginAt: new Date("2026-12-01T10:00:00.000Z"),
  };
  const client = {
    _id: new mongoose.Types.ObjectId(),
    name: "Alex Client",
    email: "alex@example.com",
    role: "user",
    status: "active",
    sessionVersion: 0,
    lastLoginAt: null,
    async save() {
      return this;
    },
  };
  const accounts = [admin, client];
  const sentSetupEmails = [];
  const service = createAdminUserService({
    emailService: {
      async sendAccountSetupEmail(email) {
        sentSetupEmails.push(email);
      },
    },
    UserModel: {
      find(filter) {
        const users = accounts.filter((user) =>
          Object.entries(filter).every(([key, value]) => {
            if (key === "$or") {
              return value.some((condition) =>
                Object.entries(condition).some(([field, expression]) =>
                  expression.test(user[field]),
                ),
              );
            }
            return user[key] === value;
          }),
        );
        const query = {
          select() {
            return query;
          },
          sort() {
            return query;
          },
          skip(count) {
            query.users = users.slice(count);
            return query;
          },
          limit(count) {
            query.users = query.users.slice(0, count);
            return query;
          },
          then(resolve, reject) {
            return Promise.resolve(query.users ?? users).then(resolve, reject);
          },
        };
        return query;
      },
      async countDocuments(filter) {
        return accounts.filter((user) =>
          Object.entries(filter).every(([key, value]) => {
            if (key === "$or") {
              return value.some((condition) =>
                Object.entries(condition).some(([field, expression]) =>
                  expression.test(user[field]),
                ),
              );
            }
            return user[key] === value;
          }),
        ).length;
      },
      async findById(id) {
        return accounts.find((user) => String(user._id) === String(id));
      },
      async findOne(filter) {
        return accounts.find((user) =>
          Object.entries(filter).every(([key, value]) => user[key] === value),
        ) ?? null;
      },
      async create(userData) {
        const user = {
          ...userData,
          _id: new mongoose.Types.ObjectId(),
          createdAt: new Date("2026-12-01T10:00:00.000Z"),
          async save() {
            return this;
          },
        };
        accounts.push(user);
        return user;
      },
    },
  });
  return { admin, client, service, sentSetupEmails, accounts };
}

test("lists users without credentials and includes account status and last login", async () => {
  const { service } = createHarness();
  const result = await service.listUsers({ page: "1", limit: "10" });

  assert.equal(result.users.length, 2);
  assert.equal(result.users[0].status, "active");
  assert.equal(result.users[0].lastLoginAt, "2026-12-01T10:00:00.000Z");
  assert.equal("password" in result.users[0], false);
  assert.deepEqual(result.pagination, {
    page: 1,
    limit: 10,
    total: 2,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
});

test("suspends and reactivates regular users while revoking their existing sessions", async () => {
  const { client, service } = createHarness();

  const suspended = await service.setUserStatus(
    new mongoose.Types.ObjectId().toString(),
    String(client._id),
    "suspended",
  );
  assert.equal(suspended.user.status, "suspended");
  assert.equal(client.sessionVersion, 1);

  const activated = await service.setUserStatus(
    new mongoose.Types.ObjectId().toString(),
    String(client._id),
    "active",
  );
  assert.equal(activated.user.status, "active");
  assert.equal(client.sessionVersion, 2);
});

test("prevents self-suspension and changing the sole administrator", async () => {
  const { admin, client, service } = createHarness();

  await assert.rejects(
    service.setUserStatus(String(admin._id), String(admin._id), "suspended"),
    { statusCode: 409 },
  );
  await assert.rejects(
    service.setUserStatus(String(admin._id), String(client._id), "deleted"),
    { statusCode: 400 },
  );
  await assert.rejects(
    service.setUserStatus(
      String(admin._id),
      String(admin._id),
      "active",
    ),
    { statusCode: 409 },
  );
});

test("creates a pending client account and emails a one-time setup token", async () => {
  const { service, sentSetupEmails, accounts } = createHarness();
  const result = await service.createUser({
    name: "  New Client ",
    email: "NEW@example.com",
  });

  assert.equal(result.user.name, "New Client");
  assert.equal(result.user.email, "new@example.com");
  assert.equal(result.user.role, "user");
  assert.equal(result.user.status, "pending");
  assert.equal(result.setupEmailSent, true);
  assert.equal(sentSetupEmails.length, 1);
  assert.match(sentSetupEmails[0].token, /^[A-Za-z0-9_-]{40,64}$/);
  assert.notEqual(accounts.at(-1).accountSetupTokenHash, sentSetupEmails[0].token);
  assert.equal(
    await bcrypt.compare(sentSetupEmails[0].token, accounts.at(-1).password),
    false,
  );
  await assert.rejects(
    service.createUser({ name: "Duplicate", email: "new@example.com" }),
    { statusCode: 409 },
  );
});

test("soft-deletes clients without removing booking references and prevents admin deletion", async () => {
  const { admin, client, service } = createHarness();
  const deleted = await service.deleteUser(String(admin._id), String(client._id));

  assert.equal(deleted.status, "deleted");
  assert.ok(deleted.deletedAt);
  assert.equal(client.status, "suspended");
  assert.equal(client.sessionVersion, 1);

  const restored = await service.setUserStatus(
    String(admin._id),
    String(client._id),
    "active",
  );
  assert.equal(restored.user.status, "active");
  assert.equal(client.deletedAt, null);
  assert.equal(client.sessionVersion, 2);

  await assert.rejects(
    service.deleteUser(String(admin._id), String(admin._id)),
    { statusCode: 409 },
  );
});
