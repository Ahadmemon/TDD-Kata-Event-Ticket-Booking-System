const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");
const { test } = require("node:test");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { createAuthService } = require("../../src/services/authService");

const jwtSecret = "account-setup-test-secret-with-at-least-32-bytes";
const setupToken = crypto.randomBytes(32).toString("base64url");
const fixedNow = new Date("2026-12-01T10:00:00.000Z");

function createHarness(expiresAt = new Date(fixedNow.getTime() + 60_000)) {
  const user = {
    _id: new mongoose.Types.ObjectId(),
    name: "Invited User",
    email: "invited@example.com",
    role: "user",
    status: "pending",
    emailVerified: false,
    sessionVersion: 0,
    accountSetupTokenHash: crypto
      .createHash("sha256")
      .update(setupToken)
      .digest("hex"),
    accountSetupExpiresAt: expiresAt,
    async save() {
      return this;
    },
  };
  const service = createAuthService({
    UserModel: {
      findOne() {
        return { select: async () => user };
      },
    },
    jwtSecret,
    termsVersion: "terms-2",
    privacyVersion: "privacy-3",
    clock: () => fixedNow,
  });
  return { service, user };
}

test("completes invited account setup with a one-time token and legal consent", async () => {
  const { service, user } = createHarness();
  const result = await service.completeAccountSetup({
    token: setupToken,
    newPassword: "a-secure-account-password",
    termsAccepted: true,
    privacyAccepted: true,
  });

  assert.equal(user.status, "active");
  assert.equal(user.emailVerified, true);
  assert.equal(user.accountSetupTokenHash, null);
  assert.equal(user.sessionVersion, 1);
  assert.equal(user.consent.termsVersion, "terms-2");
  assert.equal(user.consent.privacyVersion, "privacy-3");
  assert.equal(await bcrypt.compare("a-secure-account-password", user.password), true);
  assert.equal(jwt.verify(result.token, jwtSecret).sub, String(user._id));
});

test("rejects expired setup links without activating the account", async () => {
  const { service, user } = createHarness(new Date(fixedNow.getTime() - 1));

  await assert.rejects(
    service.completeAccountSetup({
      token: setupToken,
      newPassword: "a-secure-account-password",
      termsAccepted: true,
      privacyAccepted: true,
    }),
    { statusCode: 400 },
  );
  assert.equal(user.status, "pending");
  assert.equal(user.accountSetupTokenHash !== null, true);
});
