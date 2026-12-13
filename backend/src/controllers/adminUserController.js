const ApiResponse = require("../utils/ApiResponse");

function createAdminUserController({ adminUserService, auditLogService }) {
  async function list(req, res) {
    const result = await adminUserService.listUsers(req.query);
    return res.status(200).json(
      new ApiResponse("Users retrieved successfully.", result),
    );
  }

  async function updateStatus(req, res) {
    const { user, changed } = await adminUserService.setUserStatus(
      req.auth.userId,
      req.params.userId,
      req.body?.status,
    );
    if (changed) {
      await auditLogService.recordAdminAction({
        actorId: req.auth.userId,
        action: "user.status_updated",
        targetType: "user",
        targetId: user.id,
        details: { status: user.status },
      });
    }
    return res.status(200).json(
      new ApiResponse("User status updated successfully.", { user }),
    );
  }

  async function create(req, res) {
    const result = await adminUserService.createUser(req.body);
    await auditLogService.recordAdminAction({
      actorId: req.auth.userId,
      action: "user.created",
      targetType: "user",
      targetId: result.user.id,
      details: { email: result.user.email, status: result.user.status },
    });
    return res
      .status(201)
      .json(new ApiResponse("User account created and setup email sent.", result));
  }

  async function resendSetup(req, res) {
    const result = await adminUserService.resendSetupEmail(req.params.userId);
    await auditLogService.recordAdminAction({
      actorId: req.auth.userId,
      action: "user.setup_email_resent",
      targetType: "user",
      targetId: result.user.id,
      details: { email: result.user.email },
    });
    return res
      .status(200)
      .json(new ApiResponse("Account setup email sent.", result));
  }

  async function remove(req, res) {
    const user = await adminUserService.deleteUser(
      req.auth.userId,
      req.params.userId,
    );
    await auditLogService.recordAdminAction({
      actorId: req.auth.userId,
      action: "user.soft_deleted",
      targetType: "user",
      targetId: user.id,
      details: { email: user.email },
    });
    return res
      .status(200)
      .json(new ApiResponse("Client account removed successfully.", { user }));
  }

  return { create, list, remove, resendSetup, updateStatus };
}

module.exports = { createAdminUserController };
