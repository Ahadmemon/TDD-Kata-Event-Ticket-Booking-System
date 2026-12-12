const express = require("express");
const { createAdminEventController } = require("../controllers/adminEventController");
const { createRequireAuth, requireRole } = require("../middleware/requireAuth");
const asyncHandler = require("../utils/asyncHandler");

function createAdminEventRouter({ eventService, jwtSecret }) {
  const router = express.Router();
  const controller = createAdminEventController({ eventService });

  router.use(createRequireAuth(jwtSecret), requireRole("admin"));
  router.get("/", asyncHandler(controller.list));
  router.post("/", asyncHandler(controller.create));
  router.get("/:eventId", asyncHandler(controller.get));
  router.patch("/:eventId", asyncHandler(controller.update));
  router.patch("/:eventId/status", asyncHandler(controller.updateStatus));
  router.delete("/:eventId", asyncHandler(controller.remove));

  return router;
}

module.exports = { createAdminEventRouter };
