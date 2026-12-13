const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError");

function normalizeError(error) {
  if (error instanceof ApiError) {
    return error;
  }

  if (error.code === 11000) {
    const isEmailConflict = Boolean(error.keyPattern?.email || error.keyValue?.email);
    return new ApiError(
      409,
      isEmailConflict
        ? "An account with this email already exists."
        : "A record with this value already exists.",
    );
  }

  if (error.type === "entity.parse.failed") {
    return new ApiError(400, "Invalid JSON request body.");
  }

  if (error.type === "entity.too.large") {
    return new ApiError(413, "Request body is too large.");
  }

  if (error instanceof mongoose.Error.VersionError) {
    return new ApiError(
      409,
      "This event was changed by another request. Reload it and try again.",
    );
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return new ApiError(
      400,
      "Validation failed.",
      Object.values(error.errors).map((fieldError) => fieldError.message),
    );
  }

  if (error instanceof mongoose.Error.CastError) {
    return new ApiError(400, "A supplied value is invalid.");
  }

  return new ApiError(500, "An unexpected error occurred.");
}

function errorMiddleware(error, req, res, next) {
  const apiError = normalizeError(error);

  if (apiError.statusCode >= 500) {
    console.error(error);
  }

  return res.status(apiError.statusCode).json({
    success: false,
    message: apiError.message,
    errors: apiError.errors,
  });
}

module.exports = errorMiddleware;
