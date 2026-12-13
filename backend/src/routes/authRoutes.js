const express = require("express");
const { createAuthController } = require("../controllers/authController");
const { createAuthRateLimiter } = require("../middleware/authRateLimiter");
const asyncHandler = require("../utils/asyncHandler");

function createAuthRouter({ authService }) {
  const router = express.Router();
  const authController = createAuthController({ authService });
  const authRateLimiter = createAuthRateLimiter();

  router.post("/register", authRateLimiter, asyncHandler(authController.register));
  router.post("/login", authRateLimiter, asyncHandler(authController.login));
  router.post(
    "/account-setup",
    authRateLimiter,
    asyncHandler(authController.completeAccountSetup),
  );

  return router;
}

module.exports = { createAuthRouter };
