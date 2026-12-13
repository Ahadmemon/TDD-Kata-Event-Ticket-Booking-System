const express = require("express");
const { createBookingController } = require("../controllers/bookingController");
const { createRequireAuth } = require("../middleware/requireAuth");
const asyncHandler = require("../utils/asyncHandler");

function createEventBookingRouter({ bookingService, jwtSecret, UserModel }) {
  const router = express.Router();
  const controller = createBookingController({ bookingService });

  router.post(
    "/:eventId/book",
    createRequireAuth(jwtSecret, { UserModel }),
    asyncHandler(controller.book),
  );
  return router;
}

function createBookingRouter({ bookingService, jwtSecret, UserModel }) {
  const router = express.Router();
  const controller = createBookingController({ bookingService });
  const requireAuth = createRequireAuth(jwtSecret, { UserModel });

  router.get("/me", requireAuth, asyncHandler(controller.listMine));
  router.post(
    "/:bookingId/cancel",
    requireAuth,
    asyncHandler(controller.cancel),
  );
  return router;
}

module.exports = { createBookingRouter, createEventBookingRouter };
