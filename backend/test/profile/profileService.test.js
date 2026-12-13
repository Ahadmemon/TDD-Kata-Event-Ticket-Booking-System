const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { test } = require("node:test");
const { createProfileService } = require("../../src/services/profileService");

function createHarness({ maxPasswordResets = 3 } = {}) {
  const user = {
    _id: new mongoose.Types.ObjectId(),
    name: "Sam User",
    email: "sam@example.com",
    password: bcrypt.hashSync("current-password", 4),
    passwordResetCount: 0,
    emailVerified: true,
    sessionVersion: 2,
    notificationPreferences: {
      email: true,
      inApp: true,
      eventReminders: true,
    },
    async save() {
      return this;
    },
  };
  const sentEmails = [];
  const cloudinaryCalls = [];
  const UserModel = {
    findById(id) {
      const found = String(user._id) === String(id) ? user : null;
      return { select: async () => found };
    },
    findOne(filter) {
      if (filter.email && filter.email === user.email) return user;
      if (
        filter.emailChangeTokenHash &&
        filter.emailChangeTokenHash === user.emailChangeTokenHash
      ) {
        return {
          select: async () => user,
        };
      }
      return null;
    },
    async findOneAndUpdate(filter, update) {
      const underLimit =
        user.passwordResetCount < maxPasswordResets ||
        user.passwordResetCount === undefined;
      if (
        String(user._id) !== String(filter._id) ||
        user.password !== filter.password ||
        !underLimit
      ) {
        return null;
      }
      user.password = update.$set.password;
      user.passwordResetCount =
        (user.passwordResetCount ?? 0) + update.$inc.passwordResetCount;
      user.sessionVersion += update.$inc.sessionVersion;
      return user;
    },
  };
  const service = createProfileService({
    UserModel,
    maxPasswordResets,
    emailService: {
      async sendEmailVerification(message) {
        sentEmails.push(message);
      },
    },
    cloudinaryService: {
      createUploadSignature(userId) {
        const publicId = `gatherly/profiles/${userId}/avatar-test`;
        return {
          apiKey: "test-key",
          cloudName: "test-cloud",
          expiresAt: new Date("2026-12-01T12:10:00.000Z"),
          folder: `gatherly/profiles/${userId}`,
          publicId,
          signature: "test-signature",
          timestamp: 1796126400,
          uploadUrl: "https://api.cloudinary.com/v1_1/test-cloud/image/upload",
        };
      },
      validateUploadedImage(userId, publicId, secureUrl) {
        assert.ok(publicId.startsWith(`gatherly/profiles/${userId}/`));
        assert.ok(secureUrl.includes(publicId));
      },
      async deleteProfileImage(publicId) {
        cloudinaryCalls.push(publicId);
      },
    },
    clock: () => new Date("2026-12-01T12:00:00.000Z"),
  });
  return { service, user, sentEmails, cloudinaryCalls };
}

test("profile updates allow only owned name and phone fields", async () => {
  const { service, user } = createHarness();
  const updated = await service.updateProfile(String(user._id), {
    name: "  Samantha User ",
    phone: "+1 (202) 555-0144",
  });

  assert.equal(updated.name, "Samantha User");
  assert.equal(updated.phone, "+12025550144");
  assert.equal("password" in updated, false);
  await assert.rejects(
    service.updateProfile(String(user._id), { role: "admin" }),
    { statusCode: 400 },
  );
});

test("profile refresh reflects the account's single administrator role", async () => {
  const { service, user } = createHarness();
  user.role = "admin";

  const activeProfile = await service.getProfile(String(user._id));
  assert.equal(activeProfile.role, "admin");

  user.role = "user";
  const inactiveProfile = await service.getProfile(String(user._id));
  assert.equal(inactiveProfile.role, "user");
});

test("email changes require a single-use token and invalidate existing sessions", async () => {
  const { service, user, sentEmails } = createHarness();
  const request = await service.requestEmailChange(String(user._id), {
    email: "new@example.com",
  });

  assert.equal(request.pendingEmail, "new@example.com");
  assert.match(sentEmails[0].token, /^[A-Za-z0-9_-]{40,64}$/);
  assert.notEqual(user.emailChangeTokenHash, sentEmails[0].token);

  const verified = await service.verifyEmailChange({ token: sentEmails[0].token });
  assert.deepEqual(verified, {
    email: "new@example.com",
    emailVerified: true,
  });
  assert.equal(user.sessionVersion, 3);
  assert.equal(user.emailChangeTokenHash, null);
});

test("password changes verify the existing password and invalidate sessions", async () => {
  const { service, user } = createHarness();

  await assert.rejects(
    service.changePassword(String(user._id), {
      currentPassword: "wrong-password",
      newPassword: "new-password",
    }),
    { statusCode: 401 },
  );
  await service.changePassword(String(user._id), {
    currentPassword: "current-password",
    newPassword: "new-password",
  });

  assert.equal(await bcrypt.compare("new-password", user.password), true);
  assert.equal(user.sessionVersion, 3);
  assert.equal(user.passwordResetCount, 1);
});

test("enforces the lifetime password reset limit and reports the remaining count", async () => {
  const { service, user } = createHarness({ maxPasswordResets: 3 });
  let currentPassword = "current-password";

  for (let reset = 1; reset <= 3; reset += 1) {
    const newPassword = `new-password-${reset}`;
    await service.changePassword(String(user._id), {
      currentPassword,
      newPassword,
    });
    currentPassword = newPassword;
    const profile = await service.getProfile(String(user._id));
    assert.equal(profile.passwordResetCount, reset);
    assert.equal(profile.passwordResetsRemaining, 3 - reset);
  }

  await assert.rejects(
    service.changePassword(String(user._id), {
      currentPassword,
      newPassword: "final-password",
    }),
    { statusCode: 409 },
  );
  assert.equal(user.passwordResetCount, 3);
  assert.equal(await bcrypt.compare(currentPassword, user.password), true);
});

test("failed password reset attempts do not consume the lifetime limit", async () => {
  const { service, user } = createHarness({ maxPasswordResets: 3 });

  await assert.rejects(
    service.changePassword(String(user._id), {
      currentPassword: "incorrect-password",
      newPassword: "another-password",
    }),
    { statusCode: 401 },
  );
  assert.equal(user.passwordResetCount, 0);
});

test("concurrent password updates consume one lifetime reset and revoke one session version", async () => {
  const { service, user } = createHarness({ maxPasswordResets: 1 });
  const results = await Promise.allSettled([
    service.changePassword(String(user._id), {
      currentPassword: "current-password",
      newPassword: "first-new-password",
    }),
    service.changePassword(String(user._id), {
      currentPassword: "current-password",
      newPassword: "second-new-password",
    }),
  ]);

  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  assert.equal(user.passwordResetCount, 1);
  assert.equal(user.sessionVersion, 3);
});

test("profile image updates require the user's active signed upload", async () => {
  const { service, user, cloudinaryCalls } = createHarness();
  const signature = await service.createAvatarUploadSignature(String(user._id));
  const profile = await service.updateAvatar(String(user._id), {
    publicId: signature.publicId,
    secureUrl: `https://res.cloudinary.com/test-cloud/image/upload/v123/${signature.publicId}.jpg`,
  });

  assert.equal(profile.avatarPublicId, undefined);
  assert.equal(
    profile.avatarUrl,
    `https://res.cloudinary.com/test-cloud/image/upload/v123/${signature.publicId}.jpg`,
  );
  await assert.rejects(
    service.updateAvatar(String(user._id), {
      publicId: signature.publicId,
      secureUrl: `https://res.cloudinary.com/test-cloud/image/upload/v123/${signature.publicId}.jpg`,
    }),
    { statusCode: 400 },
  );
  await service.removeAvatar(String(user._id));
  assert.deepEqual(cloudinaryCalls, [signature.publicId]);
});
