const express = require("express");
const { createAdminBookingController } = require("../controllers/adminBookingController");
const {
  createRequireAuth,
  requirePermission,
} = require("../middleware/requireAuth");
const asyncHandler = require("../utils/asyncHandler");

function createAdminBookingRouter({
  bookingService,
  auditLogService,
  jwtSecret,
  UserModel,
}) {
  const router = express.Router();
  const controller = createAdminBookingController({
    bookingService,
    auditLogService,
  });
  router.use(createRequireAuth(jwtSecret, { UserModel }));
  router.get("/", requirePermission("bookings:read"), asyncHandler(controller.list));
  router.post(
    "/:bookingId/cancel",
    requirePermission("bookings:support"),
    asyncHandler(controller.cancel),
  );
  return router;
}

module.exports = { createAdminBookingRouter };
