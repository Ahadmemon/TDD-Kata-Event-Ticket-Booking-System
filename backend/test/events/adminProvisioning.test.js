const assert = require("node:assert/strict");
const { test } = require("node:test");
const { promoteUserToAdmin } = require("../../src/services/adminProvisioningService");

function createUserModel(users) {
  return {
    async findOne(filter) {
      return users.find(
        (user) =>
          user.role === filter.role &&
          user.email !== filter.email.$ne,
      ) ?? null;
    },
    findOneAndUpdate(filter, update) {
      const user = users.find((candidate) => candidate.email === filter.email);
      if (user) Object.assign(user, update.$set);
      return { select: async () => user ?? null };
    },
  };
}

test("promotes one existing account to the sole event administrator", async () => {
  const users = [{ email: "owner@example.com", role: "user" }];
  const promoted = await promoteUserToAdmin(
    " OWNER@example.com ",
    createUserModel(users),
  );

  assert.equal(promoted.email, "owner@example.com");
  assert.equal(promoted.role, "admin");
});

test("rejects invalid addresses, missing accounts, and a second administrator", async () => {
  const users = [{ email: "owner@example.com", role: "user" }];
  const userModel = createUserModel(users);

  await assert.rejects(promoteUserToAdmin("not-an-email", userModel), {
    message: "A valid user email address is required.",
  });
  await assert.rejects(
    promoteUserToAdmin("missing@example.com", userModel),
    { message: "No account was found for that email address." },
  );

  users.push({ email: "another-admin@example.com", role: "admin" });
  await assert.rejects(
    promoteUserToAdmin("owner@example.com", userModel),
    { message: "A single administrator is already configured." },
  );
  assert.equal(users[0].role, "user");
});
