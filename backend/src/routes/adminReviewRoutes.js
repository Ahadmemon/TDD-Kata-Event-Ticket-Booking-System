const express = require("express");
const { createReviewController } = require("../controllers/reviewController");
const {
  createRequireAuth,
  requirePermission,
} = require("../middleware/requireAuth");
const { PERMISSIONS } = require("../config/adminPermissions");
const asyncHandler = require("../utils/asyncHandler");

function createAdminReviewRouter({
  reviewService,
  auditLogService,
  jwtSecret,
  UserModel,
}) {
  const router = express.Router();
  const controller = createReviewController({ reviewService, auditLogService });
  router.use(createRequireAuth(jwtSecret, { UserModel }));
  router.get(
    "/",
    requirePermission(PERMISSIONS.REVIEWS_READ),
    asyncHandler(controller.listForModeration),
  );
  router.patch(
    "/:reviewId/moderation",
    requirePermission(PERMISSIONS.REVIEWS_MODERATE),
    asyncHandler(controller.moderate),
  );
  return router;
}

module.exports = { createAdminReviewRouter };
