const cors = require("cors");
const express = require("express");
const UserModel = require("./models/User");
const EventModel = require("./models/Event");
const BookingModel = require("./models/Booking");
const { createAuthService } = require("./services/authService");
const { createEventService } = require("./services/eventService");
const { createBookingService } = require("./services/bookingService");
const ApiError = require("./utils/ApiError");
const errorMiddleware = require("./middleware/error.middleware");
const { createAuthRouter } = require("./routes/authRoutes");
const { createAdminEventRouter } = require("./routes/adminEventRoutes");
const { createEventRouter } = require("./routes/eventRoutes");
const {
  createBookingRouter,
  createEventBookingRouter,
} = require("./routes/bookingRoutes");

function createApp({
  UserModel: injectedUserModel = UserModel,
  EventModel: injectedEventModel = EventModel,
  BookingModel: injectedBookingModel = BookingModel,
  startBookingSession,
  jwtSecret = process.env.JWT_SECRET,
  corsOrigins = process.env.CORS_ORIGINS,
} = {}) {
  const app = express();
  const eventService = createEventService({ EventModel: injectedEventModel });
  const bookingService = createBookingService({
    BookingModel: injectedBookingModel,
    EventModel: injectedEventModel,
    startSession: startBookingSession,
  });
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
  app.use(
    "/api/admin/events",
    createAdminEventRouter({
      eventService,
      jwtSecret,
    }),
  );
  app.use(
    "/api/events",
    createEventRouter({ eventService, jwtSecret }),
  );
  app.use(
    "/api/events",
    createEventBookingRouter({ bookingService, jwtSecret }),
  );
  app.use(
    "/api/bookings",
    createBookingRouter({ bookingService, jwtSecret }),
  );

  app.use((req, res, next) => next(new ApiError(404, "Route not found.")));
  app.use(errorMiddleware);

  return app;
}

module.exports = { createApp };
