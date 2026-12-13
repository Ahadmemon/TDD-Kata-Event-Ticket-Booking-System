const express = require("express");
const { createAdminUserController } = require("../controllers/adminUserController");
const {
  createRequireAuth,
  requirePermission,
} = require("../middleware/requireAuth");
const asyncHandler = require("../utils/asyncHandler");

function createAdminUserRouter({
  adminUserService,
  auditLogService,
  jwtSecret,
  UserModel,
}) {
  const router = express.Router();
  const controller = createAdminUserController({
    adminUserService,
    auditLogService,
  });
  router.use(createRequireAuth(jwtSecret, { UserModel }));
  router.get("/", requirePermission("users:read"), asyncHandler(controller.list));
  router.post(
    "/",
    requirePermission("users:manage"),
    asyncHandler(controller.create),
  );
  router.post(
    "/:userId/setup-email",
    requirePermission("users:manage"),
    asyncHandler(controller.resendSetup),
  );
  router.delete(
    "/:userId",
    requirePermission("users:manage"),
    asyncHandler(controller.remove),
  );
  router.patch(
    "/:userId/status",
    requirePermission("users:manage"),
    asyncHandler(controller.updateStatus),
  );
  return router;
}

module.exports = { createAdminUserRouter };
