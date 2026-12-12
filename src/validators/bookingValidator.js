const ApiError = require("../utils/ApiError");

function validateBookTickets(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "A booking request object is required.");
  }
  if (!Number.isSafeInteger(body.tickets) || body.tickets < 1 || body.tickets > 100_000) {
    throw new ApiError(400, "Tickets must be a whole number between 1 and 100000.");
  }
  if (body.ticketTypeId !== undefined && typeof body.ticketTypeId !== "string") {
    throw new ApiError(400, "Ticket type ID must be a string.");
  }
  return {
    tickets: body.tickets,
    ticketTypeId: body.ticketTypeId,
  };
}

module.exports = { validateBookTickets };
