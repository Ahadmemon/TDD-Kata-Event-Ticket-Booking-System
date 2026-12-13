const ApiResponse = require("../utils/ApiResponse");

function createNotificationController({ notificationService }) {
  async function listMine(req, res) {
    const data = await notificationService.listMine(req.auth.userId, req.query);
    return res
      .status(200)
      .json(new ApiResponse("Notifications retrieved successfully.", data));
  }

  async function markRead(req, res) {
    const data = await notificationService.markRead(
      req.auth.userId,
      req.params.notificationId,
    );
    return res
      .status(200)
      .json(new ApiResponse("Notification marked as read.", data));
  }

  async function markAllRead(req, res) {
    const data = await notificationService.markRead(
      req.auth.userId,
      undefined,
      true,
    );
    return res
      .status(200)
      .json(new ApiResponse("Notifications marked as read.", data));
  }

  async function deleteMine(req, res) {
    const data = await notificationService.deleteMine(
      req.auth.userId,
      req.params.notificationId,
    );
    return res
      .status(200)
      .json(new ApiResponse("Notification deleted successfully.", data));
  }

  async function deleteAllMine(req, res) {
    const data = await notificationService.deleteAllMine(req.auth.userId);
    return res
      .status(200)
      .json(new ApiResponse("Notifications deleted successfully.", data));
  }

  return { deleteAllMine, deleteMine, listMine, markAllRead, markRead };
}

module.exports = { createNotificationController };
