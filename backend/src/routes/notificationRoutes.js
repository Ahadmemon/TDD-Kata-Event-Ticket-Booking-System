const express = require("express");
const { createNotificationController } = require("../controllers/notificationController");
const { createRequireAuth } = require("../middleware/requireAuth");
const asyncHandler = require("../utils/asyncHandler");

function createNotificationRouter({
  notificationService,
  jwtSecret,
  UserModel,
}) {
  const router = express.Router();
  const controller = createNotificationController({ notificationService });
  router.use(createRequireAuth(jwtSecret, { UserModel }));
  router.get("/me", asyncHandler(controller.listMine));
  router.delete("/me", asyncHandler(controller.deleteAllMine));
  router.patch("/me/read-all", asyncHandler(controller.markAllRead));
  router.delete("/:notificationId", asyncHandler(controller.deleteMine));
  router.patch("/:notificationId/read", asyncHandler(controller.markRead));
  return router;
}

module.exports = { createNotificationRouter };
