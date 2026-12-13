const express = require("express");
const { createProfileController } = require("../controllers/profileController");
const { createAuthRateLimiter } = require("../middleware/authRateLimiter");
const { createRequireAuth } = require("../middleware/requireAuth");
const asyncHandler = require("../utils/asyncHandler");

function createProfileRouter({
  profileService,
  jwtSecret,
  UserModel,
}) {
  const router = express.Router();
  const controller = createProfileController({ profileService });
  const rateLimiter = createAuthRateLimiter();

  router.post(
    "/email/verify",
    rateLimiter,
    asyncHandler(controller.verifyEmailChange),
  );
  router.use(createRequireAuth(jwtSecret, { UserModel }));
  router.get("/me", asyncHandler(controller.getMe));
  router.patch("/me", asyncHandler(controller.updateMe));
  router.post(
    "/me/email",
    rateLimiter,
    asyncHandler(controller.requestEmailChange),
  );
  router.patch("/me/password", asyncHandler(controller.changePassword));
  router.post(
    "/me/avatar/upload-signature",
    asyncHandler(controller.createAvatarUploadSignature),
  );
  router.put("/me/avatar", asyncHandler(controller.updateAvatar));
  router.delete("/me/avatar", asyncHandler(controller.removeAvatar));
  router.patch(
    "/me/notification-preferences",
    asyncHandler(controller.updateNotificationPreferences),
  );
  router.post(
    "/me/deletion-request",
    asyncHandler(controller.requestAccountDeletion),
  );
  router.delete(
    "/me/deletion-request",
    asyncHandler(controller.cancelAccountDeletion),
  );
  return router;
}

module.exports = { createProfileRouter };
