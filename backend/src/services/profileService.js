const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError");
const {
  getAvatarInput,
  getEmailChangeInput,
  getEmailVerificationInput,
  getNotificationPreferencesInput,
  getPasswordChangeInput,
  getProfileUpdateInput,
} = require("../validators/profileValidator");

const EMAIL_CHANGE_LIFETIME_MS = 30 * 60 * 1000;
const MAX_PASSWORD_RESETS = 3;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function withSelect(query, fields) {
  return typeof query?.select === "function" ? query.select(fields) : query;
}

function toPublicProfile(user, maxPasswordResets = MAX_PASSWORD_RESETS) {
  const activeAdmin = user.role === "admin";
  const passwordResetCount = user.passwordResetCount ?? 0;
  const preferences =
    typeof user.notificationPreferences?.toObject === "function"
      ? user.notificationPreferences.toObject()
      : { ...(user.notificationPreferences ?? {}) };
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    pendingEmail: user.pendingEmail || null,
    phone: user.phone ?? "",
    avatarUrl: user.avatarUrl ?? "",
    role: activeAdmin ? "admin" : "user",
    passwordResetCount,
    passwordResetsRemaining: Math.max(0, maxPasswordResets - passwordResetCount),
    notificationPreferences: preferences,
    deletionRequestedAt: user.deletionRequestedAt ?? null,
  };
}

function createProfileService({
  UserModel,
  emailService,
  cloudinaryService,
  maxPasswordResets = MAX_PASSWORD_RESETS,
  clock = () => new Date(),
}) {
  if (!UserModel || !emailService || !cloudinaryService) {
    throw new Error("User, email, and image services are required for profiles.");
  }
  if (!Number.isSafeInteger(maxPasswordResets) || maxPasswordResets < 1) {
    throw new Error("The password reset limit must be a positive integer.");
  }

  function getNow() {
    return new Date(clock());
  }

  function validateUserId(userId) {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new ApiError(400, "A valid user ID is required.");
    }
  }

  async function findUser(userId, select = "") {
    validateUserId(userId);
    const user = await withSelect(UserModel.findById(userId), select);
    if (!user) throw new ApiError(404, "User profile not found.");
    return user;
  }

  async function getProfile(userId) {
    return toPublicProfile(await findUser(userId), maxPasswordResets);
  }

  async function updateProfile(userId, body) {
    const input = getProfileUpdateInput(body);
    const user = await findUser(userId);
    Object.assign(user, input);
    await user.save();
    return toPublicProfile(user, maxPasswordResets);
  }

  async function requestEmailChange(userId, body) {
    const { email } = getEmailChangeInput(body);
    const user = await findUser(userId);
    if (email === user.email) {
      throw new ApiError(409, "The new email address matches the current address.");
    }
    if (await UserModel.findOne({ email })) {
      throw new ApiError(409, "An account with this email already exists.");
    }

    const token = crypto.randomBytes(32).toString("base64url");
    user.pendingEmail = email;
    user.emailChangeTokenHash = hashToken(token);
    user.emailChangeExpiresAt = new Date(
      getNow().getTime() + EMAIL_CHANGE_LIFETIME_MS,
    );
    await user.save();
    await emailService.sendEmailVerification({
      email,
      name: user.name,
      token,
    });

    return {
      pendingEmail: email,
      expiresAt: user.emailChangeExpiresAt,
    };
  }

  async function verifyEmailChange(body) {
    const { token } = getEmailVerificationInput(body);
    const tokenHash = hashToken(token);
    const lookup = withSelect(
      UserModel.findOne({ emailChangeTokenHash: tokenHash }),
      "+emailChangeTokenHash +emailChangeExpiresAt",
    );
    const user = await lookup;
    if (
      !user ||
      !user.pendingEmail ||
      !user.emailChangeExpiresAt ||
      user.emailChangeExpiresAt <= getNow()
    ) {
      throw new ApiError(400, "This email verification link is invalid or expired.");
    }

    user.email = user.pendingEmail;
    user.pendingEmail = "";
    user.emailChangeTokenHash = null;
    user.emailChangeExpiresAt = null;
    user.emailVerified = true;
    user.sessionVersion = (user.sessionVersion ?? 0) + 1;
    try {
      await user.save();
    } catch (error) {
      if (error.code === 11000) {
        throw new ApiError(409, "An account with this email already exists.");
      }
      throw error;
    }
    return { email: user.email, emailVerified: true };
  }

  async function changePassword(userId, body) {
    const { currentPassword, newPassword } = getPasswordChangeInput(body);
    const user = await findUser(userId, "+password");
    const currentPasswordHash = user.password;
    if (!(await bcrypt.compare(currentPassword, currentPasswordHash))) {
      throw new ApiError(401, "Current password is incorrect.");
    }
    if (await bcrypt.compare(newPassword, currentPasswordHash)) {
      throw new ApiError(400, "New password must be different from the current password.");
    }
    const updatedUser = await UserModel.findOneAndUpdate(
      {
        _id: userId,
        password: currentPasswordHash,
        $or: [
          { passwordResetCount: { $lt: maxPasswordResets } },
          { passwordResetCount: { $exists: false } },
        ],
      },
      {
        $set: { password: await bcrypt.hash(newPassword, 12) },
        $inc: { passwordResetCount: 1, sessionVersion: 1 },
      },
      { new: true, runValidators: true },
    );
    if (!updatedUser) {
      throw new ApiError(
        409,
        "The lifetime password reset limit has been reached or the password changed in another session.",
      );
    }
    return { message: "Password changed. Sign in again with your new password." };
  }

  async function createAvatarUploadSignature(userId) {
    const user = await findUser(userId);
    const signature = cloudinaryService.createUploadSignature(userId);
    user.avatarUploadPublicId = signature.publicId;
    user.avatarUploadExpiresAt = signature.expiresAt;
    await user.save();
    return signature;
  }

  async function updateAvatar(userId, body) {
    const { publicId, secureUrl } = getAvatarInput(body);
    const user = await findUser(
      userId,
      "+avatarUploadPublicId +avatarUploadExpiresAt",
    );
    if (
      user.avatarUploadPublicId !== publicId ||
      !user.avatarUploadExpiresAt ||
      user.avatarUploadExpiresAt <= getNow()
    ) {
      throw new ApiError(400, "The profile image upload signature is invalid or expired.");
    }
    cloudinaryService.validateUploadedImage(userId, publicId, secureUrl);
    const previousPublicId = user.avatarPublicId;
    user.avatarUrl = secureUrl;
    user.avatarPublicId = publicId;
    user.avatarUploadPublicId = null;
    user.avatarUploadExpiresAt = null;
    await user.save();

    if (previousPublicId && previousPublicId !== publicId) {
      try {
        await cloudinaryService.deleteProfileImage(previousPublicId);
      } catch {
        throw new ApiError(
          502,
          "The profile image was updated, but the previous image could not be removed.",
        );
      }
    }
    return toPublicProfile(user, maxPasswordResets);
  }

  async function removeAvatar(userId) {
    const user = await findUser(userId);
    if (user.avatarPublicId) {
      await cloudinaryService.deleteProfileImage(user.avatarPublicId);
    }
    user.avatarUrl = "";
    user.avatarPublicId = "";
    user.avatarUploadPublicId = null;
    user.avatarUploadExpiresAt = null;
    await user.save();
    return toPublicProfile(user, maxPasswordResets);
  }

  async function updateNotificationPreferences(userId, body) {
    const updates = getNotificationPreferencesInput(body);
    const user = await findUser(userId);
    const current =
      typeof user.notificationPreferences?.toObject === "function"
        ? user.notificationPreferences.toObject()
        : { ...(user.notificationPreferences ?? {}) };
    user.notificationPreferences = { ...current, ...updates };
    await user.save();
    return toPublicProfile(user, maxPasswordResets);
  }

  async function requestAccountDeletion(userId) {
    const user = await findUser(userId);
    if (!user.deletionRequestedAt) {
      user.deletionRequestedAt = getNow();
      await user.save();
    }
    return { requestedAt: user.deletionRequestedAt };
  }

  async function cancelAccountDeletion(userId) {
    const user = await findUser(userId);
    if (user.deletionRequestedAt) {
      user.deletionRequestedAt = null;
      await user.save();
    }
    return { deletionRequestedAt: null };
  }

  return {
    cancelAccountDeletion,
    changePassword,
    createAvatarUploadSignature,
    getProfile,
    removeAvatar,
    requestAccountDeletion,
    requestEmailChange,
    updateAvatar,
    updateNotificationPreferences,
    updateProfile,
    verifyEmailChange,
  };
}

module.exports = {
  EMAIL_CHANGE_LIFETIME_MS,
  MAX_PASSWORD_RESETS,
  createProfileService,
  hashToken,
  toPublicProfile,
};
