const ApiError = require("../utils/ApiError");
const { isIso4217CurrencyCode } = require("../utils/currency");

const EVENT_STATUSES = ["draft", "published", "cancelled", "completed"];
const MAX_TICKET_TYPES = 20;
const MAX_IMAGES = 10;
const MAX_LIST_LIMIT = 100;
const DATE_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/;

function invalid(message, statusCode = 400) {
  throw new ApiError(statusCode, message);
}

function getObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    invalid(`${label} must be an object.`);
  }
  return value;
}

function getText(value, label, { required = true, maxLength }) {
  if (typeof value !== "string") {
    if (!required && value === undefined) return "";
    invalid(`${label} must be a string.`);
  }

  const text = value.trim();
  if ((required && !text) || text.length > maxLength) {
    invalid(`${label} is required and must be at most ${maxLength} characters.`);
  }
  return text;
}

function getDateTime(value, label) {
  if (typeof value !== "string" || !DATE_TIME_PATTERN.test(value)) {
    invalid(`${label} must be an ISO 8601 date-time with a timezone.`);
  }

  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    invalid(`${label} must be a valid calendar date.`);
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    invalid(`${label} must be a valid date-time.`);
  }
  return date;
}

function getCapacity(value, label = "Capacity") {
  if (!Number.isSafeInteger(value) || value < 1) {
    invalid(`${label} must be a positive whole number.`);
  }
  return value;
}

function getPrice(value, label = "Ticket price") {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1_000_000 ||
    Math.abs(value * 100 - Math.round(value * 100)) > 1e-8
  ) {
    invalid(`${label} must be a non-negative amount with at most two decimal places.`);
  }
  return value;
}

function getVenue(value) {
  const venue = getObject(value, "Venue");
  return {
    name: getText(venue.name, "Venue name", { maxLength: 150 }),
    address: getText(venue.address ?? "", "Venue address", {
      required: false,
      maxLength: 250,
    }),
    city: getText(venue.city ?? "", "Venue city", {
      required: false,
      maxLength: 100,
    }),
    country: getText(venue.country ?? "", "Venue country", {
      required: false,
      maxLength: 100,
    }),
  };
}

function getImages(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_IMAGES) {
    invalid(`Images must be an array with no more than ${MAX_IMAGES} URLs.`);
  }

  return value.map((image) => {
    if (typeof image !== "string" || image.length > 2048) {
      invalid("Each image must be a valid HTTP or HTTPS URL.");
    }

    let url;
    try {
      url = new URL(image);
    } catch {
      invalid("Each image must be a valid HTTP or HTTPS URL.");
    }
    if (!["http:", "https:"].includes(url.protocol)) {
      invalid("Each image must be a valid HTTP or HTTPS URL.");
    }
    return url.toString();
  });
}

function mapExistingTicketTypes(ticketTypes = []) {
  return new Map(
    ticketTypes.map((ticketType) => [
      String(ticketType._id ?? ticketType.id),
      ticketType,
    ]),
  );
}

function getTicketTypes(value, existingTicketTypes = []) {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > MAX_TICKET_TYPES
  ) {
    invalid(`Ticket types must contain between 1 and ${MAX_TICKET_TYPES} items.`);
  }

  const existingById = mapExistingTicketTypes(existingTicketTypes);
  const seenIds = new Set();
  const seenNames = new Set();
  const retainedIds = new Set();
  const ticketTypes = value.map((item, index) => {
    const ticketType = getObject(item, `Ticket type ${index + 1}`);
    const name = getText(ticketType.name, "Ticket type name", { maxLength: 80 });
    const normalizedName = name.toLowerCase();
    if (seenNames.has(normalizedName)) {
      invalid("Ticket type names must be unique within an event.");
    }
    seenNames.add(normalizedName);

    const suppliedId = ticketType.id ?? ticketType._id;
    let existing;
    let id;
    if (suppliedId !== undefined) {
      id = String(suppliedId);
      if (seenIds.has(id)) {
        invalid("Ticket type IDs must be unique within an event.");
      }
      seenIds.add(id);
      existing = existingById.get(id);
      if (!existing) {
        invalid("A ticket type ID does not belong to this event.");
      }
      retainedIds.add(id);
    }

    const capacity = getCapacity(ticketType.capacity, "Ticket type capacity");
    const sold = existing ? Number(existing.sold ?? 0) : 0;
    if (capacity < sold) {
      invalid("Ticket type capacity cannot be lower than tickets already sold.", 409);
    }

    const cleanTicketType = {
      name,
      description: getText(ticketType.description ?? "", "Ticket type description", {
        required: false,
        maxLength: 500,
      }),
      price: getPrice(ticketType.price),
      capacity,
      sold,
    };
    if (existing) cleanTicketType._id = existing._id ?? existing.id;
    return cleanTicketType;
  });

  for (const [id, existing] of existingById) {
    if (!retainedIds.has(id) && Number(existing.sold ?? 0) > 0) {
      invalid("A ticket type with sold tickets cannot be removed.", 409);
    }
  }

  return ticketTypes;
}

function getBookingLimits(value = {}) {
  const limits = getObject(value, "Booking limits");
  const minPerOrder = Object.hasOwn(limits, "minPerOrder") ? limits.minPerOrder : 1;
  const maxPerOrder = Object.hasOwn(limits, "maxPerOrder") ? limits.maxPerOrder : 10;
  const maxPerUser = Object.hasOwn(limits, "maxPerUser")
    ? limits.maxPerUser
    : maxPerOrder;

  for (const [name, number] of Object.entries({
    minPerOrder,
    maxPerOrder,
    maxPerUser,
  })) {
    if (!Number.isSafeInteger(number) || number < 1) {
      invalid(`Booking limit ${name} must be a positive whole number.`);
    }
  }
  if (minPerOrder > maxPerOrder || maxPerOrder > maxPerUser) {
    invalid("Booking limits must satisfy minPerOrder <= maxPerOrder <= maxPerUser.");
  }
  return { minPerOrder, maxPerOrder, maxPerUser };
}

function getAgeRestriction(value = {}) {
  const restriction = getObject(value, "Age restriction");
  function getAge(key) {
    const age = restriction[key];
    if (age === undefined || age === null || age === "") return null;
    if (!Number.isSafeInteger(age) || age < 0 || age > 120) {
      invalid(`Age restriction ${key} must be a whole number between 0 and 120.`);
    }
    return age;
  }
  const minAge = getAge("minAge");
  const maxAge = getAge("maxAge");
  if (minAge !== null && maxAge !== null && minAge > maxAge) {
    invalid("Minimum age cannot be greater than maximum age.");
  }
  return { minAge, maxAge };
}

function getCurrency(value, defaultCurrency) {
  const currency =
    value === undefined
      ? defaultCurrency
      : typeof value === "string"
        ? value.trim().toUpperCase()
        : "";
  if (!isIso4217CurrencyCode(currency)) {
    invalid("Currency must be a supported ISO 4217 currency code.");
  }
  return currency;
}

function validateCompleteEvent(
  body,
  {
    now = new Date(),
    status = "draft",
    existingTicketTypes = [],
    defaultCurrency = "INR",
  } = {},
) {
  const input = getObject(body, "Event");
  const eventCode = getText(input.eventCode, "Event code", { maxLength: 32 }).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(eventCode)) {
    invalid("Event code must be 3 to 32 letters, numbers, hyphens, or underscores.");
  }

  const title = getText(input.title, "Title", { maxLength: 150 });
  const description = getText(input.description, "Description", {
    required: false,
    maxLength: 5000,
  });
  const category = getText(input.category, "Category", { maxLength: 80 }).toLowerCase();
  const currency = getCurrency(input.currency, defaultCurrency);
  const startsAt = getDateTime(input.startsAt, "Start time");
  const endsAt = getDateTime(input.endsAt, "End time");
  const registrationDeadline =
    input.registrationDeadline === undefined
      ? startsAt
      : getDateTime(input.registrationDeadline, "Registration deadline");

  if (startsAt <= now && status !== "completed" && status !== "cancelled") {
    invalid("Event start time must be in the future.");
  }
  if (endsAt <= startsAt) {
    invalid("Event end time must be after its start time.");
  }
  if (registrationDeadline > startsAt) {
    invalid("Registration deadline must be on or before the event start time.");
  }

  const capacity = getCapacity(input.capacity);
  const ticketTypes = getTicketTypes(input.ticketTypes, existingTicketTypes);
  if (ticketTypes.reduce((total, ticketType) => total + ticketType.capacity, 0) !== capacity) {
    invalid("Event capacity must equal the total capacity of its ticket types.");
  }

  const bookingLimits = getBookingLimits(
    input.bookingLimits === undefined ? {} : input.bookingLimits,
  );
  const ageRestriction = getAgeRestriction(
    input.ageRestriction === undefined ? {} : input.ageRestriction,
  );
  return {
    eventCode,
    title,
    description,
    category,
    currency,
    startsAt,
    endsAt,
    registrationDeadline,
    venue: getVenue(input.venue),
    images: getImages(input.images),
    capacity,
    ticketTypes,
    bookingLimits,
    ageRestriction,
    status,
  };
}

function validateCreateEvent(body, now = new Date(), defaultCurrency = "INR") {
  const input = getObject(body, "Event");
  if (input.status !== undefined && input.status !== "draft") {
    invalid("New events must be created as drafts and published separately.");
  }
  return validateCompleteEvent(input, {
    now,
    status: "draft",
    defaultCurrency,
  });
}

function validateUpdateEvent(body, currentEvent, now = new Date()) {
  const input = getObject(body, "Event update");
  if (Object.hasOwn(input, "status")) {
    invalid("Update event status through the status endpoint.");
  }
  if (Object.hasOwn(input, "bookingLimits")) {
    getObject(input.bookingLimits, "Booking limits");
  }
  const editableFields = [
    "eventCode",
    "title",
    "description",
    "category",
    "currency",
    "startsAt",
    "endsAt",
    "registrationDeadline",
    "venue",
    "images",
    "capacity",
    "ticketTypes",
    "bookingLimits",
    "ageRestriction",
  ];
  if (!editableFields.some((field) => Object.hasOwn(input, field))) {
    invalid("At least one editable event field is required.");
  }

  const currentTicketTypes = (currentEvent.ticketTypes ?? []).map((ticketType) => ({
    id: String(ticketType._id ?? ticketType.id),
    name: ticketType.name,
    description: ticketType.description ?? "",
    price: ticketType.price,
    capacity: ticketType.capacity,
    sold: ticketType.sold ?? 0,
  }));
  const merged = {
    eventCode: currentEvent.eventCode,
    title: currentEvent.title,
    description: currentEvent.description,
    category: currentEvent.category,
    currency: currentEvent.currency ?? "USD",
    startsAt: new Date(currentEvent.startsAt).toISOString(),
    endsAt: new Date(currentEvent.endsAt).toISOString(),
    registrationDeadline: new Date(currentEvent.registrationDeadline).toISOString(),
    venue: currentEvent.venue,
    images: currentEvent.images ?? [],
    capacity: currentEvent.capacity,
    ticketTypes: currentTicketTypes,
    bookingLimits: currentEvent.bookingLimits,
    ageRestriction: currentEvent.ageRestriction,
    ...input,
    bookingLimits: {
      ...(currentEvent.bookingLimits ?? {}),
      ...(input.bookingLimits ?? {}),
    },
  };

  return validateCompleteEvent(merged, {
    now,
    status: currentEvent.status,
    existingTicketTypes: currentEvent.ticketTypes ?? [],
  });
}

function getQueryText(value, label, maxLength) {
  if (value === undefined) return undefined;
  return getText(value, label, { required: false, maxLength });
}

function getQueryInteger(value, label, defaultValue, maximum) {
  if (value === undefined) return defaultValue;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    invalid(`${label} must be a positive whole number.`);
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number > maximum) {
    invalid(`${label} must be no greater than ${maximum}.`);
  }
  return number;
}

function getQueryPrice(value, label) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(value)) {
    invalid(`${label} must be a non-negative amount with at most two decimal places.`);
  }
  return Number(value);
}

function validateEventListQuery(query = {}) {
  const input = getObject(query, "Event listing query");
  const page = getQueryInteger(input.page, "Page", 1, Number.MAX_SAFE_INTEGER);
  const limit = getQueryInteger(input.limit, "Limit", 20, MAX_LIST_LIMIT);
  const status = input.status;
  if (status !== undefined && !EVENT_STATUSES.includes(status)) {
    invalid("Status must be draft, published, cancelled, or completed.");
  }

  const sortBy = input.sortBy ?? "startsAt";
  if (!["startsAt", "createdAt", "title", "category", "price"].includes(sortBy)) {
    invalid("Sort field must be startsAt, createdAt, title, category, or price.");
  }
  const sortOrder = input.sortOrder ?? "asc";
  if (!["asc", "desc"].includes(sortOrder)) {
    invalid("Sort order must be asc or desc.");
  }

  const startDate =
    input.startDate === undefined
      ? undefined
      : getDateTime(input.startDate, "Start date filter");
  const endDate =
    input.endDate === undefined
      ? undefined
      : getDateTime(input.endDate, "End date filter");
  if (startDate && endDate && startDate > endDate) {
    invalid("Start date filter must be on or before the end date filter.");
  }

  const minPrice = getQueryPrice(input.minPrice, "Minimum price");
  const maxPrice = getQueryPrice(input.maxPrice, "Maximum price");
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    invalid("Minimum price cannot be greater than maximum price.");
  }
  const currency =
    input.currency === undefined ? undefined : getCurrency(input.currency);
  if (
    (minPrice !== undefined || maxPrice !== undefined || sortBy === "price") &&
    currency === undefined
  ) {
    invalid("Currency is required when filtering or sorting by price.");
  }

  return {
    page,
    limit,
    search: getQueryText(input.search, "Search", 120),
    venue: getQueryText(input.venue, "Venue", 150),
    status,
    category: getQueryText(input.category, "Category", 80)?.toLowerCase(),
    currency,
    sortBy,
    sortOrder,
    startDate,
    endDate,
    minPrice,
    maxPrice,
  };
}

function validateEventStatus(value) {
  if (!EVENT_STATUSES.includes(value)) {
    invalid("Status must be draft, published, cancelled, or completed.");
  }
  return value;
}

function validateSeatAddition(body) {
  const input = getObject(body, "Seat addition");
  if (!Number.isSafeInteger(input.seats) || input.seats < 1 || input.seats > 100_000) {
    invalid("Seats must be a whole number between 1 and 100000.");
  }
  if (input.ticketTypeId !== undefined && typeof input.ticketTypeId !== "string") {
    invalid("Ticket type ID must be a string.");
  }
  return {
    seats: input.seats,
    ticketTypeId: input.ticketTypeId,
  };
}

module.exports = {
  EVENT_STATUSES,
  validateCreateEvent,
  validateEventListQuery,
  validateEventStatus,
  validateSeatAddition,
  validateUpdateEvent,
};
