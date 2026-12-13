const mongoose = require("mongoose");
const { isIso4217CurrencyCode } = require("../utils/currency");

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const ticketTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    price: {
      type: Number,
      required: true,
      min: 0,
      max: 1_000_000,
      validate: {
        validator: (price) =>
          Math.abs(price * 100 - Math.round(price * 100)) < 1e-8,
        message: "Ticket price must have at most two decimal places.",
      },
    },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Ticket type capacity must be a positive whole number.",
      },
    },
    sold: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Sold ticket count must be a non-negative whole number.",
      },
    },
  },
  { _id: true },
);

ticketTypeSchema.pre("validate", function validateTicketAvailability() {
  if (this.sold > this.capacity) {
    this.invalidate("capacity", "Ticket type capacity cannot be lower than tickets sold.");
  }
});

const bookingLimitsSchema = new mongoose.Schema(
  {
    minPerOrder: {
      type: Number,
      min: 1,
      default: 1,
      validate: Number.isSafeInteger,
    },
    maxPerOrder: {
      type: Number,
      min: 1,
      default: 10,
      validate: Number.isSafeInteger,
    },
    maxPerUser: {
      type: Number,
      min: 1,
      default: 10,
      validate: Number.isSafeInteger,
    },
  },
  { _id: false },
);

const ageRestrictionSchema = new mongoose.Schema(
  {
    minAge: { type: Number, min: 0, max: 120, default: null },
    maxAge: { type: Number, min: 0, max: 120, default: null },
  },
  { _id: false },
);

const venueSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    address: { type: String, trim: true, maxlength: 250, default: "" },
    city: { type: String, trim: true, maxlength: 100, default: "" },
    country: { type: String, trim: true, maxlength: 100, default: "" },
  },
  { _id: false },
);

const eventSchema = new mongoose.Schema(
  {
    eventCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      minlength: 3,
      maxlength: 32,
      match: /^[A-Z0-9][A-Z0-9_-]{2,31}$/,
    },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 5000, default: "" },
    category: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    currency: {
      type: String,
      uppercase: true,
      trim: true,
      validate: {
        validator: isIso4217CurrencyCode,
        message: "Currency must be an ISO 4217 currency code.",
      },
    },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    registrationDeadline: { type: Date, required: true },
    venue: { type: venueSchema, required: true },
    images: {
      type: [{ type: String, trim: true, maxlength: 2048 }],
      default: [],
      validate: {
        validator: (images) => images.length <= 10 && images.every(isHttpUrl),
        message: "Event images must be HTTP or HTTPS URLs, with no more than 10 images.",
      },
    },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Event capacity must be a positive whole number.",
      },
    },
    ticketTypes: { type: [ticketTypeSchema], default: [] },
    bookingLimits: { type: bookingLimitsSchema, default: () => ({}) },
    ageRestriction: { type: ageRestrictionSchema, default: () => ({}) },
    status: {
      type: String,
      enum: ["draft", "published", "cancelled", "completed"],
      default: "draft",
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true, optimisticConcurrency: true },
);

eventSchema.pre("validate", function validateEventInvariants() {
  const ticketCapacity = this.ticketTypes.reduce(
    (total, ticketType) => total + ticketType.capacity,
    0,
  );
  const ticketTypeNames = this.ticketTypes.map((ticketType) =>
    String(ticketType.name ?? "").toLowerCase(),
  );
  if (this.ticketTypes.length === 0 || ticketCapacity !== this.capacity) {
    this.invalidate(
      "ticketTypes",
      "Ticket type capacities must add up to the event capacity.",
    );
  }
  if (new Set(ticketTypeNames).size !== ticketTypeNames.length) {
    this.invalidate("ticketTypes", "Ticket type names must be unique.");
  }
  if (this.startsAt && this.endsAt && this.endsAt <= this.startsAt) {
    this.invalidate("endsAt", "Event end time must be after its start time.");
  }
  if (
    this.startsAt &&
    this.registrationDeadline &&
    this.registrationDeadline > this.startsAt
  ) {
    this.invalidate(
      "registrationDeadline",
      "Registration deadline must be on or before the event start time.",
    );
  }
  const { minPerOrder, maxPerOrder, maxPerUser } = this.bookingLimits ?? {};
  if (
    minPerOrder > maxPerOrder ||
    maxPerOrder > maxPerUser
  ) {
    this.invalidate(
      "bookingLimits",
      "Booking limits must satisfy minPerOrder <= maxPerOrder <= maxPerUser.",
    );
  }
  const { minAge, maxAge } = this.ageRestriction ?? {};
  if (
    (minAge !== null && minAge !== undefined && !Number.isSafeInteger(minAge)) ||
    (maxAge !== null && maxAge !== undefined && !Number.isSafeInteger(maxAge)) ||
    (minAge !== null &&
      minAge !== undefined &&
      maxAge !== null &&
      maxAge !== undefined &&
      minAge > maxAge)
  ) {
    this.invalidate(
      "ageRestriction",
      "Age restrictions must use whole ages between 0 and 120, with minimum no greater than maximum.",
    );
  }
});

eventSchema.index({ status: 1, startsAt: 1 });
eventSchema.index({ category: 1, status: 1, startsAt: 1 });
eventSchema.index({
  title: "text",
  description: "text",
  category: "text",
  "venue.name": "text",
  "venue.city": "text",
});

module.exports = mongoose.model("Event", eventSchema);
