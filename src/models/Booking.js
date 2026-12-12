const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    ticketTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    ticketTypeName: { type: String, required: true, trim: true, maxlength: 80 },
    tickets: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Ticket count must be a positive whole number.",
      },
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
      max: 1_000_000,
      validate: {
        validator: (price) => Math.abs(price * 100 - Math.round(price * 100)) < 1e-8,
        message: "Booking price must have at most two decimal places.",
      },
    },
    totalPrice: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (price) => Math.abs(price * 100 - Math.round(price * 100)) < 1e-8,
        message: "Booking total must have at most two decimal places.",
      },
    },
    bookedAt: { type: Date, required: true, default: Date.now },
    cancelledAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["confirmed", "cancelled"],
      default: "confirmed",
      required: true,
    },
  },
  { timestamps: true, optimisticConcurrency: true },
);

bookingSchema.pre("validate", function validateBookingTotal() {
  if (
    Number.isSafeInteger(this.tickets) &&
    Number.isFinite(this.unitPrice) &&
    Number.isFinite(this.totalPrice)
  ) {
    const expectedTotal = Math.round(this.unitPrice * 100 * this.tickets) / 100;
    if (Math.abs(this.totalPrice - expectedTotal) > 1e-8) {
      this.invalidate("totalPrice", "Booking total must match its ticket count and unit price.");
    }
  }
});

bookingSchema.index({ userId: 1, eventId: 1, status: 1 });
bookingSchema.index({ userId: 1, bookedAt: -1 });

module.exports = mongoose.model("Booking", bookingSchema);
