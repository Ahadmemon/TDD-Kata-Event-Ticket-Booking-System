class ApiError extends Error {
  constructor(statusCode, message, errors = []) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.errors = Array.isArray(errors) ? errors : [errors];

    Error.captureStackTrace?.(this, ApiError);
  }
}

module.exports = ApiError;
