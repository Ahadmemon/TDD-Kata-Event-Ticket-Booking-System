const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createCloudinaryService } = require("../../src/services/cloudinaryService");

test("creates short-lived signed uploads scoped to the user's profile folder", () => {
  let signedParameters;
  const configCalls = [];
  const service = createCloudinaryService({
    env: {
      CLOUDINARY_CLOUD_NAME: "test-cloud",
      CLOUDINARY_API_KEY: "test-key",
      CLOUDINARY_API_SECRET: "test-secret",
    },
    cloudinaryClient: {
      config(settings) {
        configCalls.push(settings);
      },
      utils: {
        api_sign_request(parameters, secret) {
          signedParameters = { ...parameters, secret };
          return "signature";
        },
      },
    },
    clock: () => new Date("2026-12-01T12:00:00.000Z"),
  });
  const signature = service.createUploadSignature("user-123");

  assert.equal(signature.apiKey, "test-key");
  assert.equal(signature.cloudName, "test-cloud");
  assert.match(
    signature.publicId,
    /^gatherly\/profiles\/user-123\/avatar-[a-f0-9-]{36}$/,
  );
  assert.equal(signature.signature, "signature");
  assert.deepEqual(signedParameters, {
    allowed_formats: "jpg,jpeg,png,webp",
    folder: "gatherly/profiles/user-123",
    max_file_size: 5_000_000,
    public_id: signature.publicId.split("/").at(-1),
    timestamp: Math.floor(new Date("2026-12-01T12:00:00.000Z").getTime() / 1000),
    secret: "test-secret",
  });
  assert.deepEqual(configCalls[0], {
    cloud_name: "test-cloud",
    api_key: "test-key",
    api_secret: "test-secret",
    secure: true,
  });
  assert.equal(
    signature.expiresAt.getTime(),
    new Date("2026-12-01T12:10:00.000Z").getTime(),
  );
});

test("only accepts profile image URLs matching the signed Cloudinary asset", () => {
  const service = createCloudinaryService({
    env: {
      CLOUDINARY_CLOUD_NAME: "test-cloud",
      CLOUDINARY_API_KEY: "test-key",
      CLOUDINARY_API_SECRET: "test-secret",
    },
    cloudinaryClient: {
      config() {},
      utils: { api_sign_request: () => "signature" },
    },
  });
  const publicId = "gatherly/profiles/user-123/avatar-123";
  const validUrl =
    "https://res.cloudinary.com/test-cloud/image/upload/v123/gatherly/profiles/user-123/avatar-123.jpg";

  assert.equal(service.validateUploadedImage("user-123", publicId, validUrl), true);
  assert.throws(
    () =>
      service.validateUploadedImage(
        "other-user",
        publicId,
        validUrl,
      ),
    { statusCode: 400 },
  );
  assert.throws(
    () =>
      service.validateUploadedImage(
        "user-123",
        publicId,
        validUrl.replace("test-cloud", "attacker-cloud"),
      ),
    { statusCode: 400 },
  );
});
