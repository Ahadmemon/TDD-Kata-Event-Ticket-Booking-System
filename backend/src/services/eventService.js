const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError");
const {
  validateCreateEvent,
  validateEventListQuery,
  validateEventStatus,
  validateSeatAddition,
  validateUpdateEvent,
} = require("../validators/eventValidator");

function toIsoString(value) {
  return new Date(value).toISOString();
}

function toPublicEvent(event) {
  const data = typeof event.toObject === "function" ? event.toObject() : event;
  const ticketTypes = (data.ticketTypes ?? []).map((ticketType) => ({
    id: String(ticketType._id ?? ticketType.id),
    name: ticketType.name,
    description: ticketType.description ?? "",
    price: ticketType.price,
    capacity: ticketType.capacity,
    sold: ticketType.sold ?? 0,
    available: ticketType.capacity - (ticketType.sold ?? 0),
  }));
  const sold = ticketTypes.reduce((total, ticketType) => total + ticketType.sold, 0);
  const ageRestriction =
    typeof data.ageRestriction?.toObject === "function"
      ? data.ageRestriction.toObject()
      : { ...(data.ageRestriction ?? {}) };

  return {
    id: String(data._id ?? data.id),
    eventCode: data.eventCode,
    title: data.title,
    description: data.description,
    category: data.category,
    currency: data.currency ?? "USD",
    startsAt: toIsoString(data.startsAt),
    endsAt: toIsoString(data.endsAt),
    registrationDeadline: toIsoString(data.registrationDeadline),
    venue:
      typeof data.venue?.toObject === "function"
        ? data.venue.toObject()
        : { ...data.venue },
    images: [...(data.images ?? [])],
    capacity: data.capacity,
    sold,
    availableCapacity: data.capacity - sold,
    ticketTypes,
    bookingLimits:
      typeof data.bookingLimits?.toObject === "function"
        ? data.bookingLimits.toObject()
        : { ...data.bookingLimits },
    ageRestriction,
    status: data.status,
    createdBy: String(data.createdBy),
    createdAt: data.createdAt ? toIsoString(data.createdAt) : undefined,
    updatedAt: data.updatedAt ? toIsoString(data.updatedAt) : undefined,
  };
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function createEventMatch(query) {
  const match = {};
  const disjunctions = [];
  if (query.status) match.status = query.status;
  if (query.category) match.category = query.category;
  if (query.startDate || query.endDate) {
    match.startsAt = {};
    if (query.startDate) match.startsAt.$gte = query.startDate;
    if (query.endDate) match.startsAt.$lte = query.endDate;
  }
  if (query.search) match.$text = { $search: query.search };
  if (query.venue) {
    const venuePattern = new RegExp(escapeRegExp(query.venue), "i");
    disjunctions.push([
      { "venue.name": venuePattern },
      { "venue.address": venuePattern },
      { "venue.city": venuePattern },
      { "venue.country": venuePattern },
    ]);
  }
  if (query.currency) {
    if (query.currency === "USD") {
      disjunctions.push([
        { currency: "USD" },
        { currency: { $exists: false } },
      ]);
    } else {
      match.currency = query.currency;
    }
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const price = {};
    if (query.minPrice !== undefined) price.$gte = query.minPrice;
    if (query.maxPrice !== undefined) price.$lte = query.maxPrice;
    match.ticketTypes = { $elemMatch: { price } };
  }
  if (disjunctions.length === 1) {
    match.$or = disjunctions[0];
  } else if (disjunctions.length > 1) {
    match.$and = disjunctions.map(($or) => ({ $or }));
  }
  return match;
}

function createListPipeline(query) {
  const sortField = query.sortBy === "price" ? "lowestPrice" : query.sortBy;
  const sortDirection = query.sortOrder === "desc" ? -1 : 1;
  const offset = (query.page - 1) * query.limit;

  return [
    { $match: createEventMatch(query) },
    { $addFields: { lowestPrice: { $min: "$ticketTypes.price" } } },
    {
      $facet: {
        metadata: [{ $count: "total" }],
        data: [
          { $sort: { [sortField]: sortDirection, _id: 1 } },
          { $skip: offset },
          { $limit: query.limit },
        ],
      },
    },
  ];
}

function createEventService({
  EventModel,
  defaultCurrency = "INR",
  clock = () => new Date(),
}) {
  if (!EventModel) {
    throw new Error("An event model is required by the event service.");
  }

  function getNow() {
    return new Date(clock());
  }

  function validateId(eventId) {
    if (!mongoose.Types.ObjectId.isValid(eventId)) {
      throw new ApiError(400, "A valid event ID is required.");
    }
  }

  async function findEvent(eventId) {
    validateId(eventId);
    const event = await EventModel.findById(eventId);
    if (!event) throw new ApiError(404, "Event not found.");
    return event;
  }

  async function createEvent(body, adminId) {
    const eventData = validateCreateEvent(body, getNow(), defaultCurrency);
    const existing = await EventModel.findOne({ eventCode: eventData.eventCode });
    if (existing) {
      throw new ApiError(409, "An event with this event code already exists.");
    }

    const event = await EventModel.create({
      ...eventData,
      createdBy: adminId,
    });
    return toPublicEvent(event);
  }

  async function listEvents(query) {
    const options = validateEventListQuery(query);
    const [result = { metadata: [], data: [] }] = await EventModel.aggregate(
      createListPipeline(options),
    );
    const total = result.metadata[0]?.total ?? 0;
    const totalPages = Math.ceil(total / options.limit);

    return {
      events: result.data.map(toPublicEvent),
      pagination: {
        page: options.page,
        limit: options.limit,
        total,
        totalPages,
        hasNextPage: options.page < totalPages,
        hasPreviousPage: options.page > 1 && totalPages > 0,
      },
    };
  }

  async function listPublicEvents(query) {
    if (query.status !== undefined && query.status !== "published") {
      throw new ApiError(400, "Public event listings only support published events.");
    }
    const options = validateEventListQuery(query);
    const pipeline = createListPipeline({ ...options, status: "published" });
    pipeline.splice(1, 0, { $match: { startsAt: { $gt: getNow() } } });
    const [result = { metadata: [], data: [] }] = await EventModel.aggregate(pipeline);
    const total = result.metadata[0]?.total ?? 0;
    const totalPages = Math.ceil(total / options.limit);

    return {
      events: result.data.map(toPublicEvent),
      pagination: {
        page: options.page,
        limit: options.limit,
        total,
        totalPages,
        hasNextPage: options.page < totalPages,
        hasPreviousPage: options.page > 1 && totalPages > 0,
      },
    };
  }

  async function getEvent(eventId) {
    return toPublicEvent(await findEvent(eventId));
  }

  async function getPublicEvent(eventId) {
    const event = await findEvent(eventId);
    if (event.status !== "published" || event.startsAt <= getNow()) {
      throw new ApiError(404, "Event not found.");
    }
    return toPublicEvent(event);
  }

  async function updateEvent(eventId, body) {
    const event = await findEvent(eventId);
    if (["cancelled", "completed"].includes(event.status)) {
      throw new ApiError(409, "Cancelled or completed events cannot be edited.");
    }

    const eventData = validateUpdateEvent(body, event, getNow());
    const duplicate = await EventModel.findOne({ eventCode: eventData.eventCode });
    if (duplicate && String(duplicate._id) !== String(event._id)) {
      throw new ApiError(409, "An event with this event code already exists.");
    }

    Object.assign(event, eventData);
    await event.save();
    return toPublicEvent(event);
  }

  async function updateEventStatus(eventId, requestedStatus) {
    const status = validateEventStatus(requestedStatus);
    const event = await findEvent(eventId);
    if (event.status === status) return toPublicEvent(event);

    const now = getNow();
    const canCancel = ["draft", "published"].includes(event.status) && status === "cancelled";
    const canPublish =
      event.status === "draft" &&
      status === "published" &&
      event.startsAt > now &&
      event.registrationDeadline > now;
    const canComplete =
      event.status === "published" &&
      status === "completed" &&
      event.endsAt <= now;

    if (!canCancel && !canPublish && !canComplete) {
      throw new ApiError(409, "This event status transition is not allowed.");
    }

    event.status = status;
    await event.save();
    return toPublicEvent(event);
  }

  async function deleteEvent(eventId) {
    const event = await findEvent(eventId);
    const sold = event.ticketTypes.reduce(
      (total, ticketType) => total + Number(ticketType.sold ?? 0),
      0,
    );
    if (sold > 0) {
      throw new ApiError(409, "An event with sold tickets cannot be deleted.");
    }

    await EventModel.findByIdAndDelete(eventId);
    return { id: String(event._id), eventCode: event.eventCode };
  }

  async function addSeats(eventId, body) {
    const { seats, ticketTypeId } = validateSeatAddition(body);
    const event = await findEvent(eventId);
    const now = getNow();
    if (!["draft", "published"].includes(event.status) || event.startsAt <= now) {
      throw new ApiError(409, "Seats cannot be added to a cancelled, completed, or started event.");
    }

    let ticketType;
    if (ticketTypeId !== undefined) {
      if (!mongoose.Types.ObjectId.isValid(ticketTypeId)) {
        throw new ApiError(400, "A valid ticket type ID is required.");
      }
      ticketType = event.ticketTypes.find(
        (item) => String(item._id ?? item.id) === ticketTypeId,
      );
    } else if (event.ticketTypes.length === 1) {
      [ticketType] = event.ticketTypes;
    } else {
      throw new ApiError(400, "Ticket type ID is required when the event has multiple ticket types.");
    }

    if (!ticketType) throw new ApiError(404, "Ticket type not found.");
    ticketType.capacity += seats;
    event.capacity += seats;
    await event.save();
    return toPublicEvent(event);
  }

  return {
    addSeats,
    createEvent,
    deleteEvent,
    getEvent,
    getPublicEvent,
    listEvents,
    listPublicEvents,
    updateEvent,
    updateEventStatus,
  };
}

module.exports = {
  createEventMatch,
  createEventService,
  createListPipeline,
  toPublicEvent,
};
