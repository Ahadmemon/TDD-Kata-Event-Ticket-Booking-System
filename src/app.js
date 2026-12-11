const cors = require("cors");
const express = require("express");
const UserModel = require("./models/User");
const { createAuthService } = require("./services/authService");
const ApiError = require("./utils/ApiError");
const errorMiddleware = require("./middleware/error.middleware");
const { createAuthRouter } = require("./routes/authRoutes");

function createApp({
  UserModel: injectedUserModel = UserModel,
  jwtSecret = process.env.JWT_SECRET,
  corsOrigins = process.env.CORS_ORIGINS,
} = {}) {
  const app = express();
  const allowedOrigins = Array.isArray(corsOrigins)
    ? corsOrigins
    : String(corsOrigins ?? "")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }

        return callback(new ApiError(403, "Origin is not allowed."));
      },
    }),
  );
  app.use(express.json({ limit: "10kb" }));
  app.use(
    "/api/auth",
    createAuthRouter({
      authService: createAuthService({
        UserModel: injectedUserModel,
        jwtSecret,
      }),
    }),
  );

  app.use((req, res, next) => next(new ApiError(404, "Route not found.")));
  app.use(errorMiddleware);

  return app;
}

module.exports = { createApp };
