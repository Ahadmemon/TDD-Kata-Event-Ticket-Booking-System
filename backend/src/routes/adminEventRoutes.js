const express = require("express");
const { createAdminEventController } = require("../controllers/adminEventController");
const {
  createRequireAuth,
  requirePermission,
} = require("../middleware/requireAuth");
const asyncHandler = require("../utils/asyncHandler");

function createAdminEventRouter({
  eventService,
  auditLogService,
  notificationService,
  reviewService,
  jwtSecret,
  UserModel,
}) {
  const router = express.Router();
  const controller = createAdminEventController({
    eventService,
    auditLogService,
    notificationService,
    reviewService,
  });

  router.use(createRequireAuth(jwtSecret, { UserModel }));
  router.get("/", requirePermission("events:read"), asyncHandler(controller.list));
  router.post(
    "/",
    requirePermission("events:manage"),
    asyncHandler(controller.create),
  );
  router.get(
    "/:eventId",
    requirePermission("events:read"),
    asyncHandler(controller.get),
  );
  router.patch(
    "/:eventId",
    requirePermission("events:manage"),
    asyncHandler(controller.update),
  );
  router.patch(
    "/:eventId/status",
    requirePermission("events:manage"),
    asyncHandler(controller.updateStatus),
  );
  router.delete(
    "/:eventId",
    requirePermission("events:manage"),
    asyncHandler(controller.remove),
  );

  return router;
}

module.exports = { createAdminEventRouter };
