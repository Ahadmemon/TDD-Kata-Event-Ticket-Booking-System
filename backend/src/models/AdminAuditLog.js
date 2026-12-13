const mongoose = require("mongoose");

const adminAuditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    actorType: {
      type: String,
      enum: ["admin", "system"],
      required: true,
    },
    action: { type: String, required: true, trim: true, maxlength: 100 },
    targetType: { type: String, required: true, trim: true, maxlength: 100 },
    targetId: { type: String, required: true, trim: true, maxlength: 100 },
    details: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
  },
  { timestamps: true, versionKey: false },
);

adminAuditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model("AdminAuditLog", adminAuditLogSchema);
