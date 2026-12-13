const mongoose = require("mongoose");
const { EMAIL_PATTERN } = require("../utils/validation");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: EMAIL_PATTERN,
    },
    password: { type: String, required: true, select: false },
    passwordResetCount: { type: Number, min: 0, default: 0 },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    status: {
      type: String,
      enum: ["pending", "active", "suspended"],
      default: "active",
      index: true,
    },
    lastLoginAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null, index: true },
    accountSetupTokenHash: {
      type: String,
      select: false,
      default: null,
      index: true,
    },
    accountSetupExpiresAt: { type: Date, select: false, default: null },
    sessionVersion: { type: Number, min: 0, default: 0 },
    emailVerified: { type: Boolean, default: false },
    pendingEmail: { type: String, lowercase: true, trim: true, maxlength: 254, default: "" },
    emailChangeTokenHash: { type: String, select: false, default: null },
    emailChangeExpiresAt: { type: Date, select: false, default: null },
    phone: { type: String, trim: true, maxlength: 30, default: "" },
    avatarUrl: { type: String, trim: true, maxlength: 2048, default: "" },
    avatarPublicId: { type: String, trim: true, maxlength: 255, default: "" },
    avatarUploadPublicId: { type: String, select: false, default: null },
    avatarUploadExpiresAt: { type: Date, select: false, default: null },
    deletionRequestedAt: { type: Date, default: null },
    consent: {
      termsAcceptedAt: { type: Date, default: null },
      termsVersion: { type: String, maxlength: 30, default: "" },
      privacyAcceptedAt: { type: Date, default: null },
      privacyVersion: { type: String, maxlength: 30, default: "" },
    },
    notificationPreferences: {
      email: { type: Boolean, default: true },
      inApp: { type: Boolean, default: true },
      eventReminders: { type: Boolean, default: true },
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("User", userSchema);
