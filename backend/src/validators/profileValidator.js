const ApiError = require("../utils/ApiError");
const { EMAIL_PATTERN } = require("../utils/validation");

function getObject(body, label) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, `${label} must be an object.`);
  }
  return body;
}

function getProfileUpdateInput(body) {
  const input = getObject(body, "Profile");
  if (Object.keys(input).some((key) => !["name", "phone"].includes(key))) {
    throw new ApiError(400, "Only name and mobile number can be changed here.");
  }
  const result = {};
  if (Object.hasOwn(input, "name")) {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name || name.length > 100) {
      throw new ApiError(400, "Name is required and must be at most 100 characters.");
    }
    result.name = name;
  }
  if (Object.hasOwn(input, "phone")) {
    if (typeof input.phone !== "string") {
      throw new ApiError(400, "Mobile number must be a string.");
    }
    const phone = input.phone.trim();
    const normalized = phone.replace(/[\s().-]/g, "");
    if (phone && !/^\+?[1-9]\d{6,14}$/.test(normalized)) {
      throw new ApiError(400, "Mobile number must contain 7 to 15 digits.");
    }
    result.phone = normalized;
  }
  if (Object.keys(result).length === 0) {
    throw new ApiError(400, "At least one profile field is required.");
  }
  return result;
}

function getEmailChangeInput(body) {
  const input = getObject(body, "Email change");
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new ApiError(400, "A valid email address is required.");
  }
  return { email };
}

function getEmailVerificationInput(body) {
  const input = getObject(body, "Email verification");
  const token = typeof input.token === "string" ? input.token.trim() : "";
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    throw new ApiError(400, "A valid email verification token is required.");
  }
  return { token };
}

function getPasswordChangeInput(body) {
  const input = getObject(body, "Password change");
  const currentPassword = input.currentPassword;
  const newPassword = input.newPassword;
  if (
    typeof currentPassword !== "string" ||
    !currentPassword ||
    Buffer.byteLength(currentPassword, "utf8") > 72
  ) {
    throw new ApiError(400, "Current password is required.");
  }
  if (
    typeof newPassword !== "string" ||
    newPassword.length < 8 ||
    Buffer.byteLength(newPassword, "utf8") > 72
  ) {
    throw new ApiError(400, "New password must be 8 to 72 bytes long.");
  }
  return { currentPassword, newPassword };
}

function getNotificationPreferencesInput(body) {
  const input = getObject(body, "Notification preferences");
  const allowed = ["email", "inApp", "eventReminders"];
  if (
    Object.keys(input).length === 0 ||
    Object.keys(input).some((key) => !allowed.includes(key)) ||
    Object.values(input).some((value) => typeof value !== "boolean")
  ) {
    throw new ApiError(400, "Notification preferences must contain boolean values.");
  }
  return input;
}

function getAvatarInput(body) {
  const input = getObject(body, "Profile image");
  if (
    typeof input.publicId !== "string" ||
    input.publicId.length > 255 ||
    typeof input.secureUrl !== "string" ||
    input.secureUrl.length > 2048
  ) {
    throw new ApiError(400, "A valid signed profile image upload is required.");
  }
  return { publicId: input.publicId, secureUrl: input.secureUrl };
}

module.exports = {
  getAvatarInput,
  getEmailChangeInput,
  getEmailVerificationInput,
  getNotificationPreferencesInput,
  getPasswordChangeInput,
  getProfileUpdateInput,
};
