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
  if (!Array.isArray(body.attendees) || body.attendees.length !== body.tickets) {
    throw new ApiError(400, "Provide one attendee for each ticket.");
  }
  const attendees = body.attendees.map((attendee, index) => {
    if (!attendee || typeof attendee !== "object" || Array.isArray(attendee)) {
      throw new ApiError(400, `Attendee ${index + 1} must be an object.`);
    }
    const name = typeof attendee.name === "string" ? attendee.name.trim() : "";
    if (!name || name.length > 100) {
      throw new ApiError(400, `Attendee ${index + 1} must have a name up to 100 characters.`);
    }
    if (!Number.isSafeInteger(attendee.age) || attendee.age < 0 || attendee.age > 120) {
      throw new ApiError(400, `Attendee ${index + 1} age must be a whole number between 0 and 120.`);
    }
    return { name, age: attendee.age };
  });
  return {
    tickets: body.tickets,
    ticketTypeId: body.ticketTypeId,
    attendees,
  };
}

module.exports = { validateBookTickets };
