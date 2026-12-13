const crypto = require("node:crypto");
const cloudinary = require("cloudinary").v2;
const ApiError = require("../utils/ApiError");

const PROFILE_UPLOAD_LIFETIME_MS = 10 * 60 * 1000;

function createCloudinaryService({
  env = process.env,
  cloudinaryClient = cloudinary,
  clock = () => new Date(),
} = {}) {
  function getCredentials() {
    const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = env.CLOUDINARY_API_SECRET?.trim();
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ApiError(503, "Profile image storage is not configured.");
    }
    cloudinaryClient.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    return { cloudName, apiKey, apiSecret };
  }

  function createUploadSignature(userId) {
    const { cloudName, apiKey, apiSecret } = getCredentials();
    const timestamp = Math.floor(new Date(clock()).getTime() / 1000);
    const folder = `gatherly/profiles/${userId}`;
    const publicId = `avatar-${crypto.randomUUID()}`;
    const parameters = {
      allowed_formats: "jpg,jpeg,png,webp",
      folder,
      max_file_size: 5_000_000,
      public_id: publicId,
      timestamp,
    };
    const signature = cloudinaryClient.utils.api_sign_request(
      parameters,
      apiSecret,
    );

    return {
      apiKey,
      allowedFormats: ["jpg", "jpeg", "png", "webp"],
      cloudName,
      expiresAt: new Date((timestamp + PROFILE_UPLOAD_LIFETIME_MS / 1000) * 1000),
      folder,
      publicId: `${folder}/${publicId}`,
      maxFileSize: 5_000_000,
      signature,
      timestamp,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    };
  }

  function validateUploadedImage(userId, publicId, secureUrl) {
    const { cloudName } = getCredentials();
    const expectedPrefix = `gatherly/profiles/${userId}/`;
    if (
      typeof publicId !== "string" ||
      !publicId.startsWith(expectedPrefix) ||
      typeof secureUrl !== "string"
    ) {
      throw new ApiError(400, "A valid profile image upload is required.");
    }

    let url;
    try {
      url = new URL(secureUrl);
    } catch {
      throw new ApiError(400, "A valid profile image URL is required.");
    }
    if (
      url.protocol !== "https:" ||
      url.hostname !== "res.cloudinary.com" ||
      !url.pathname.startsWith(`/${cloudName}/image/upload/`) ||
      url.search ||
      url.hash
    ) {
      throw new ApiError(400, "The profile image URL is not a trusted Cloudinary upload.");
    }
    const uploadPath = url.pathname.split("/image/upload/")[1] ?? "";
    if (!/\.(?:jpe?g|png|webp)$/i.test(uploadPath)) {
      throw new ApiError(400, "Profile images must use JPEG, PNG, or WebP format.");
    }
    const assetPath = uploadPath.replace(/^v\d+\//, "").replace(/\.[a-z0-9]+$/i, "");
    if (assetPath !== publicId) {
      throw new ApiError(400, "The profile image does not match the signed upload.");
    }
    return true;
  }

  async function deleteProfileImage(publicId) {
    getCredentials();
    if (!publicId) return;
    const result = await cloudinaryClient.uploader.destroy(publicId, {
      invalidate: true,
      resource_type: "image",
    });
    if (!["ok", "not_found"].includes(result?.result)) {
      throw new ApiError(502, "Cloudinary could not remove the profile image.");
    }
  }

  return {
    createUploadSignature,
    deleteProfileImage,
    validateUploadedImage,
  };
}

module.exports = {
  PROFILE_UPLOAD_LIFETIME_MS,
  createCloudinaryService,
};
