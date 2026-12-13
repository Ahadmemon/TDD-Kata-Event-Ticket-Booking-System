const express = require("express");
const { createReviewController } = require("../controllers/reviewController");
const { createRequireAuth } = require("../middleware/requireAuth");
const asyncHandler = require("../utils/asyncHandler");

function createReviewRouter({ reviewService, jwtSecret, UserModel }) {
  const router = express.Router();
  const controller = createReviewController({ reviewService });

  router.get(
    "/:eventId/reviews/me",
    createRequireAuth(jwtSecret, { UserModel }),
    asyncHandler(controller.getMine),
  );
  router.get("/:eventId/reviews", asyncHandler(controller.listForEvent));
  router.put(
    "/:eventId/reviews/me",
    createRequireAuth(jwtSecret, { UserModel }),
    asyncHandler(controller.submit),
  );
  return router;
}

module.exports = { createReviewRouter };
