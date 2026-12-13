const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { createApp } = require("../../src/app");

const jwtSecret = "admin-user-routes-test-secret-with-at-least-32-bytes";
const adminId = new mongoose.Types.ObjectId();
const clientId = new mongoose.Types.ObjectId();
const users = new Map([
  [
    String(adminId),
    {
      _id: adminId,
      name: "Primary Admin",
      email: "admin@example.com",
      role: "admin",
      status: "active",
      sessionVersion: 0,
    },
  ],
  [
    String(clientId),
    {
      _id: clientId,
      name: "Client User",
      email: "client@example.com",
      role: "user",
      status: "active",
      sessionVersion: 0,
    },
  ],
]);
const setupEmails = [];
const auditEntries = [];
let server;
let baseUrl;

function queryFor(user) {
  const query = {
    select: async () => user,
    then(resolve, reject) {
      return Promise.resolve(user).then(resolve, reject);
    },
  };
  return query;
}

const UserModel = {
  findById(id) {
    return queryFor(users.get(String(id)) ?? null);
  },
  findOne(filter) {
    return queryFor(
      [...users.values()].find((user) =>
        Object.entries(filter).every(([key, value]) => user[key] === value),
      ) ?? null,
    );
  },
  find(filter) {
    const matches = [...users.values()].filter((user) =>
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
    let result = matches;
    const query = {
      select() {
        return query;
      },
      sort() {
        return query;
      },
      skip(count) {
        result = result.slice(count);
        return query;
      },
      limit(count) {
        result = result.slice(0, count);
        return query;
      },
      then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return query;
  },
  async countDocuments(filter) {
    return [...users.values()].filter((user) =>
      Object.entries(filter).every(([key, value]) => user[key] === value),
    ).length;
  },
  async create(input) {
    const user = {
      ...input,
      _id: new mongoose.Types.ObjectId(),
      async save() {
        users.set(String(this._id), this);
        return this;
      },
    };
    users.set(String(user._id), user);
    return user;
  },
};

async function request(path, { method = "GET", token, body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, body: await response.json() };
}

before(async () => {
  const app = createApp({
    UserModel,
    AdminAuditLogModel: {
      async create(entries) {
        auditEntries.push(...entries);
        return entries;
      },
    },
    emailService: {
      async sendAccountSetupEmail(email) {
        setupEmails.push(email);
      },
      async sendEmailVerification() {},
      async sendNotificationEmail() {},
    },
    jwtSecret,
    corsOrigins: [],
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test("admin user endpoints enforce access and complete a safe client setup flow", async () => {
  const adminToken = jwt.sign(
    { sub: String(adminId), role: "admin", sessionVersion: 0 },
    jwtSecret,
  );
  const clientToken = jwt.sign(
    { sub: String(clientId), role: "user", sessionVersion: 0 },
    jwtSecret,
  );

  assert.equal((await request("/api/admin/users")).response.status, 401);
  assert.equal(
    (await request("/api/admin/users", { token: clientToken })).response.status,
    403,
  );

  const created = await request("/api/admin/users", {
    method: "POST",
    token: adminToken,
    body: { name: "Invited User", email: "invited@example.com", role: "admin" },
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.data.user.role, "user");
  assert.equal(created.body.data.user.status, "pending");
  assert.equal("password" in created.body.data.user, false);
  assert.equal(setupEmails.length, 1);

  const setup = await request("/api/auth/account-setup", {
    method: "POST",
    body: {
      token: setupEmails[0].token,
      newPassword: "secure-password-for-client",
      termsAccepted: true,
      privacyAccepted: true,
    },
  });
  assert.equal(setup.response.status, 200);
  assert.equal(setup.body.data.user.role, "user");
  assert.equal(users.get(created.body.data.user.id).status, "active");

  const listing = await request("/api/admin/users?search=invited", {
    token: adminToken,
  });
  assert.equal(listing.response.status, 200);
  assert.equal(listing.body.data.users.length, 1);
  assert.equal("password" in listing.body.data.users[0], false);

  const changedRole = await request(
    `/api/admin/users/${created.body.data.user.id}/status`,
    {
      method: "PATCH",
      token: adminToken,
      body: { status: "admin" },
    },
  );
  assert.equal(changedRole.response.status, 400);

  const deleted = await request(`/api/admin/users/${created.body.data.user.id}`, {
    method: "DELETE",
    token: adminToken,
  });
  assert.equal(deleted.response.status, 200);
  assert.equal(deleted.body.data.user.status, "deleted");
  assert.ok(users.has(created.body.data.user.id));
  assert.ok(auditEntries.some((entry) => entry.action === "user.soft_deleted"));
});
