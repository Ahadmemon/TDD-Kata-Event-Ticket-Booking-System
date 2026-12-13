const mongoose = require("mongoose");
const { isIso4217CurrencyCode } = require("../utils/currency");

const attendeeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    age: { type: Number, required: true, min: 0, max: 120, validate: Number.isSafeInteger },
  },
  { _id: false },
);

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
    attendees: { type: [attendeeSchema], default: [] },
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
    currency: {
      type: String,
      uppercase: true,
      trim: true,
      validate: {
        validator: (currency) =>
          currency === undefined || isIso4217CurrencyCode(currency),
        message: "Booking currency must be an ISO 4217 currency code.",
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
  const attendees = this.attendees ?? [];
  if (attendees.length > 0 && attendees.length !== this.tickets) {
    this.invalidate(
      "attendees",
      "Attendee count must match the number of tickets.",
    );
  }
});

bookingSchema.index({ userId: 1, eventId: 1, status: 1 });
bookingSchema.index({ userId: 1, bookedAt: -1 });

module.exports = mongoose.model("Booking", bookingSchema);
