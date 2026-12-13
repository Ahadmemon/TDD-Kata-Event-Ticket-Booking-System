const ApiResponse = require("../utils/ApiResponse");

function createProfileController({ profileService }) {
  async function getMe(req, res) {
    const profile = await profileService.getProfile(req.auth.userId);
    return res
      .status(200)
      .json(new ApiResponse("Profile retrieved successfully.", { profile }));
  }

  async function updateMe(req, res) {
    const profile = await profileService.updateProfile(req.auth.userId, req.body);
    return res
      .status(200)
      .json(new ApiResponse("Profile updated successfully.", { profile }));
  }

  async function requestEmailChange(req, res) {
    const result = await profileService.requestEmailChange(
      req.auth.userId,
      req.body,
    );
    return res
      .status(202)
      .json(new ApiResponse("Email verification sent.", result));
  }

  async function verifyEmailChange(req, res) {
    const result = await profileService.verifyEmailChange(req.body);
    return res
      .status(200)
      .json(new ApiResponse("Email address verified successfully.", result));
  }

  async function changePassword(req, res) {
    const result = await profileService.changePassword(req.auth.userId, req.body);
    return res
      .status(200)
      .json(new ApiResponse("Password changed successfully.", result));
  }

  async function createAvatarUploadSignature(req, res) {
    const signature = await profileService.createAvatarUploadSignature(
      req.auth.userId,
    );
    return res
      .status(200)
      .json(new ApiResponse("Profile image upload authorized.", signature));
  }

  async function updateAvatar(req, res) {
    const profile = await profileService.updateAvatar(
      req.auth.userId,
      req.body,
    );
    return res
      .status(200)
      .json(new ApiResponse("Profile image updated successfully.", { profile }));
  }

  async function removeAvatar(req, res) {
    const profile = await profileService.removeAvatar(req.auth.userId);
    return res
      .status(200)
      .json(new ApiResponse("Profile image removed successfully.", { profile }));
  }

  async function updateNotificationPreferences(req, res) {
    const profile = await profileService.updateNotificationPreferences(
      req.auth.userId,
      req.body,
    );
    return res.status(200).json(
      new ApiResponse("Notification preferences updated successfully.", {
        profile,
      }),
    );
  }

  async function requestAccountDeletion(req, res) {
    const result = await profileService.requestAccountDeletion(req.auth.userId);
    return res
      .status(202)
      .json(new ApiResponse("Account deletion request recorded.", result));
  }

  async function cancelAccountDeletion(req, res) {
    const result = await profileService.cancelAccountDeletion(req.auth.userId);
    return res
      .status(200)
      .json(new ApiResponse("Account deletion request cancelled.", result));
  }

  return {
    cancelAccountDeletion,
    changePassword,
    createAvatarUploadSignature,
    getMe,
    removeAvatar,
    requestAccountDeletion,
    requestEmailChange,
    updateAvatar,
    updateMe,
    updateNotificationPreferences,
    verifyEmailChange,
  };
}

module.exports = { createProfileController };
