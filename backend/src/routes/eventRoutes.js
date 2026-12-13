const express = require("express");
const { createAdminEventController } = require("../controllers/adminEventController");
const {
  createRequireAuth,
  requirePermission,
} = require("../middleware/requireAuth");
const asyncHandler = require("../utils/asyncHandler");

function createEventRouter({
  eventService,
  auditLogService,
  reviewService,
  jwtSecret,
  UserModel,
}) {
  const router = express.Router();
  const controller = createAdminEventController({
    eventService,
    auditLogService,
    reviewService,
  });
  const requireAdmin = [
    createRequireAuth(jwtSecret, { UserModel }),
    requirePermission("events:manage"),
  ];

  router.get("/search", asyncHandler(controller.listPublic));
  router.get("/", asyncHandler(controller.listPublic));
  router.get("/:eventId", asyncHandler(controller.getPublic));
  router.post("/", ...requireAdmin, asyncHandler(controller.create));
  router.put("/:eventId", ...requireAdmin, asyncHandler(controller.update));
  router.patch("/:eventId", ...requireAdmin, asyncHandler(controller.update));
  router.patch(
    "/:eventId/status",
    ...requireAdmin,
    asyncHandler(controller.updateStatus),
  );
  router.post(
    "/:eventId/add-seats",
    ...requireAdmin,
    asyncHandler(controller.addSeats),
  );
  router.delete("/:eventId", ...requireAdmin, asyncHandler(controller.remove));

  return router;
}

module.exports = { createEventRouter };
