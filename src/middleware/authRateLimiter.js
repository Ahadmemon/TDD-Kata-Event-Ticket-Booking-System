const { rateLimit } = require("express-rate-limit");
const ApiError = require("../utils/ApiError");

function createAuthRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res, next, options) {
      return next(
        new ApiError(
          options.statusCode,
          "Too many authentication requests. Try again later.",
        ),
      );
    },
  });
}

module.exports = { createAuthRateLimiter };
