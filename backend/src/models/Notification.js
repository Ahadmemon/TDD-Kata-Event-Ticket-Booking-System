const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: { type: String, required: true, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    relatedType: { type: String, trim: true, maxlength: 80, default: "" },
    relatedId: { type: String, trim: true, maxlength: 100, default: "" },
    dedupeKey: { type: String, trim: true, maxlength: 200, default: undefined },
    inAppVisible: { type: Boolean, default: true },
    emailStatus: {
      type: String,
      enum: ["not_requested", "not_configured", "pending", "sent", "failed"],
      default: "not_requested",
    },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index(
  { dedupeKey: 1 },
  { unique: true, sparse: true },
);

module.exports = mongoose.model("Notification", notificationSchema);
