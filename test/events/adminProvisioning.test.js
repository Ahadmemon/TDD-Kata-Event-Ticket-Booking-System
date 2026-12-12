const assert = require("node:assert/strict");
const { test } = require("node:test");
const { promoteUserToAdmin } = require("../../src/services/adminProvisioningService");

test("promotes an existing account by normalized email without a public endpoint", async () => {
  let update;
  const expectedUser = { _id: "user-id" };
  const UserModel = {
    findOneAndUpdate(filter, changes, options) {
      update = { filter, changes, options };
      return { select: async () => expectedUser };
    },
  };

  const user = await promoteUserToAdmin("  ADMIN@EXAMPLE.COM ", UserModel);

  assert.equal(user, expectedUser);
  assert.deepEqual(update, {
    filter: { email: "admin@example.com" },
    changes: { $set: { role: "admin" } },
    options: { new: true, runValidators: true },
  });
});

test("rejects malformed or unknown accounts during admin promotion", async () => {
  const UserModel = {
    findOneAndUpdate() {
      return { select: async () => null };
    },
  };

  await assert.rejects(
    promoteUserToAdmin("not-an-email", UserModel),
    /valid user email/,
  );
  await assert.rejects(
    promoteUserToAdmin("missing@example.com", UserModel),
    /No account was found/,
  );
});
