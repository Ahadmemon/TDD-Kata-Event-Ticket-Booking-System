const ApiResponse = require("../utils/ApiResponse");

function createBookingController({ bookingService }) {
  async function book(req, res) {
    const booking = await bookingService.bookTickets(
      req.auth.userId,
      req.params.eventId,
      req.body,
    );
    return res
      .status(201)
      .json(new ApiResponse("Tickets booked successfully.", { booking }));
  }

  async function listMine(req, res) {
    const bookings = await bookingService.listMyBookings(req.auth.userId);
    return res
      .status(200)
      .json(new ApiResponse("Bookings retrieved successfully.", { bookings }));
  }

  async function cancel(req, res) {
    const booking = await bookingService.cancelBooking(
      req.auth.userId,
      req.params.bookingId,
    );
    return res
      .status(200)
      .json(new ApiResponse("Booking cancelled successfully.", { booking }));
  }

  return { book, cancel, listMine };
}

module.exports = { createBookingController };
