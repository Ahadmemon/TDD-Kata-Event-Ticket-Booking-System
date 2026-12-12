const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError");
const { validateBookTickets } = require("../validators/bookingValidator");

function toPublicBooking(booking) {
  const data = typeof booking.toObject === "function" ? booking.toObject() : booking;
  const populatedEvent =
    data.eventId &&
    typeof data.eventId === "object" &&
    !(data.eventId instanceof mongoose.Types.ObjectId)
      ? data.eventId
      : null;

  return {
    id: String(data._id ?? data.id),
    userId: String(data.userId),
    eventId: String(populatedEvent?._id ?? populatedEvent?.id ?? data.eventId),
    event: populatedEvent
      ? {
          id: String(populatedEvent._id ?? populatedEvent.id),
          eventCode: populatedEvent.eventCode,
          title: populatedEvent.title,
          startsAt: new Date(populatedEvent.startsAt).toISOString(),
          endsAt: new Date(populatedEvent.endsAt).toISOString(),
          venue: populatedEvent.venue,
        }
      : undefined,
    ticketTypeId: String(data.ticketTypeId),
    ticketTypeName: data.ticketTypeName,
    tickets: data.tickets,
    unitPrice: data.unitPrice,
    totalPrice: data.totalPrice,
    bookedAt: new Date(data.bookedAt).toISOString(),
    cancelledAt: data.cancelledAt ? new Date(data.cancelledAt).toISOString() : null,
    status: data.status,
  };
}

function createBookingService({
  BookingModel,
  EventModel,
  startSession = () => mongoose.startSession(),
  clock = () => new Date(),
}) {
  if (!BookingModel || !EventModel) {
    throw new Error("Booking and event models are required by the booking service.");
  }

  function getNow() {
    return new Date(clock());
  }

  function validateId(id, label) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(400, `A valid ${label} is required.`);
    }
  }

  async function inTransaction(action) {
    const session = await startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await action(session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  }

  function getTicketType(event, ticketTypeId) {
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
      throw new ApiError(400, "Ticket type ID is required for this event.");
    }

    if (!ticketType) throw new ApiError(404, "Ticket type not found.");
    return ticketType;
  }

  async function bookTickets(userId, eventId, body) {
    validateId(userId, "user ID");
    validateId(eventId, "event ID");
    const { tickets, ticketTypeId } = validateBookTickets(body);

    return inTransaction(async (session) => {
      const event = await EventModel.findById(eventId).session(session);
      if (!event || event.status !== "published") {
        throw new ApiError(404, "Event not found.");
      }

      const now = getNow();
      if (event.startsAt <= now) {
        throw new ApiError(409, "Tickets cannot be booked after the event has started.");
      }
      if (event.registrationDeadline <= now) {
        throw new ApiError(409, "The registration deadline for this event has passed.");
      }

      const ticketType = getTicketType(event, ticketTypeId);
      const limits = event.bookingLimits;
      if (tickets < limits.minPerOrder || tickets > limits.maxPerOrder) {
        throw new ApiError(
          400,
          `Ticket count must be between ${limits.minPerOrder} and ${limits.maxPerOrder} per order.`,
        );
      }

      const priorBookings = await BookingModel.find({
        userId,
        eventId,
        status: "confirmed",
      }).session(session);
      const alreadyBooked = priorBookings.reduce(
        (total, booking) => total + booking.tickets,
        0,
      );
      if (alreadyBooked + tickets > limits.maxPerUser) {
        throw new ApiError(
          409,
          `This booking would exceed the limit of ${limits.maxPerUser} tickets per user.`,
        );
      }

      const available = ticketType.capacity - ticketType.sold;
      if (tickets > available) {
        throw new ApiError(409, "Not enough tickets are available.");
      }

      ticketType.sold += tickets;
      await event.save({ session });

      const unitPrice = ticketType.price;
      const totalPrice = Math.round(unitPrice * 100 * tickets) / 100;
      const [booking] = await BookingModel.create(
        [
          {
            userId,
            eventId,
            ticketTypeId: ticketType._id ?? ticketType.id,
            ticketTypeName: ticketType.name,
            tickets,
            unitPrice,
            totalPrice,
            bookedAt: now,
            status: "confirmed",
          },
        ],
        { session },
      );

      return toPublicBooking(booking);
    });
  }

  async function listMyBookings(userId) {
    validateId(userId, "user ID");
    const bookings = await BookingModel.find({ userId })
      .sort({ bookedAt: -1 })
      .populate({
        path: "eventId",
        select: "eventCode title startsAt endsAt venue",
      });
    return bookings.map(toPublicBooking);
  }

  async function cancelBooking(userId, bookingId) {
    validateId(userId, "user ID");
    validateId(bookingId, "booking ID");

    return inTransaction(async (session) => {
      const booking = await BookingModel.findOne({
        _id: bookingId,
        userId,
      }).session(session);
      if (!booking) throw new ApiError(404, "Booking not found.");
      if (booking.status !== "confirmed") {
        throw new ApiError(409, "This booking has already been cancelled.");
      }

      const event = await EventModel.findById(booking.eventId).session(session);
      if (!event) throw new ApiError(409, "The event for this booking no longer exists.");
      const now = getNow();
      if (event.startsAt <= now) {
        throw new ApiError(409, "A booking cannot be cancelled after the event starts.");
      }

      const ticketType = event.ticketTypes.find(
        (item) => String(item._id ?? item.id) === String(booking.ticketTypeId),
      );
      if (!ticketType || ticketType.sold < booking.tickets) {
        throw new Error("Booking inventory is inconsistent with event ticket availability.");
      }

      ticketType.sold -= booking.tickets;
      await event.save({ session });
      booking.status = "cancelled";
      booking.cancelledAt = now;
      await booking.save({ session });
      return toPublicBooking(booking);
    });
  }

  return { bookTickets, cancelBooking, listMyBookings };
}

module.exports = { createBookingService, toPublicBooking };
