const ApiResponse = require("../utils/ApiResponse");

function createAdminBookingController({
  bookingService,
  auditLogService,
}) {
  async function list(req, res) {
    const data = await bookingService.listAdminBookings(req.query);
    return res
      .status(200)
      .json(new ApiResponse("Bookings retrieved successfully.", data));
  }

  async function cancel(req, res) {
    const booking = await bookingService.cancelBookingAsAdmin(
      req.params.bookingId,
    );
    await auditLogService.recordAdminAction({
      actorId: req.auth.userId,
      action: "booking.cancelled_by_admin",
      targetType: "booking",
      targetId: booking.id,
      details: { userId: booking.userId, eventId: booking.eventId },
    });
    return res
      .status(200)
      .json(new ApiResponse("Booking cancelled successfully.", { booking }));
  }

  return { cancel, list };
}

module.exports = { createAdminBookingController };
