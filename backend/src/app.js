const cors = require("cors");
const express = require("express");
const UserModel = require("./models/User");
const EventModel = require("./models/Event");
const BookingModel = require("./models/Booking");
const AdminAuditLogModel = require("./models/AdminAuditLog");
const ReviewModel = require("./models/Review");
const NotificationModel = require("./models/Notification");
const { createAuthService } = require("./services/authService");
const { createEventService } = require("./services/eventService");
const { createBookingService } = require("./services/bookingService");
const { createAuditLogService } = require("./services/auditLogService");
const { createEmailService } = require("./services/emailService");
const { createCloudinaryService } = require("./services/cloudinaryService");
const { createProfileService } = require("./services/profileService");
const { createReviewService } = require("./services/reviewService");
const { createNotificationService } = require("./services/notificationService");
const { createAdminUserService } = require("./services/adminUserService");
const ApiError = require("./utils/ApiError");
const errorMiddleware = require("./middleware/error.middleware");
const { createAuthRouter } = require("./routes/authRoutes");
const { createAdminEventRouter } = require("./routes/adminEventRoutes");
const { createEventRouter } = require("./routes/eventRoutes");
const {
  createBookingRouter,
  createEventBookingRouter,
} = require("./routes/bookingRoutes");
const { createProfileRouter } = require("./routes/profileRoutes");
const { createReviewRouter } = require("./routes/reviewRoutes");
const { createAdminReviewRouter } = require("./routes/adminReviewRoutes");
const { createNotificationRouter } = require("./routes/notificationRoutes");
const { createAdminUserRouter } = require("./routes/adminUserRoutes");
const { createAdminBookingRouter } = require("./routes/adminBookingRoutes");

function createApp({
  UserModel: injectedUserModel = UserModel,
  EventModel: injectedEventModel = EventModel,
  BookingModel: injectedBookingModel = BookingModel,
  AdminAuditLogModel: injectedAdminAuditLogModel = AdminAuditLogModel,
  ReviewModel: injectedReviewModel = ReviewModel,
  NotificationModel: injectedNotificationModel = NotificationModel,
  startBookingSession,
  emailService = createEmailService(),
  jwtSecret = process.env.JWT_SECRET,
  corsOrigins = process.env.CORS_ORIGINS,
  defaultEventCurrency = process.env.DEFAULT_EVENT_CURRENCY ?? "INR",
  maxPasswordResets = Number(process.env.MAX_PASSWORD_RESETS ?? 3),
} = {}) {
  const app = express();
  const eventService = createEventService({
    EventModel: injectedEventModel,
    defaultCurrency: defaultEventCurrency,
  });
  const notificationService = createNotificationService({
    NotificationModel: injectedNotificationModel,
    UserModel: injectedUserModel,
    BookingModel: injectedBookingModel,
    EventModel: injectedEventModel,
    emailService,
  });
  const bookingService = createBookingService({
    BookingModel: injectedBookingModel,
    EventModel: injectedEventModel,
    notificationService,
    startSession: startBookingSession,
  });
  const auditLogService = createAuditLogService({
    AdminAuditLogModel: injectedAdminAuditLogModel,
  });
  const adminUserService = createAdminUserService({
    UserModel: injectedUserModel,
    emailService,
  });
  const profileService = createProfileService({
    UserModel: injectedUserModel,
    emailService,
    cloudinaryService: createCloudinaryService(),
    maxPasswordResets,
  });
  const reviewService = createReviewService({
    ReviewModel: injectedReviewModel,
    EventModel: injectedEventModel,
    BookingModel: injectedBookingModel,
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
    "/api/profile",
    createProfileRouter({
      profileService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );
  app.use(
    "/api/notifications",
    createNotificationRouter({
      notificationService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );
  app.use(
    "/api/events",
    createReviewRouter({
      reviewService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );
  app.use(
    "/api/admin/reviews",
    createAdminReviewRouter({
      reviewService,
      auditLogService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );
  app.use(
    "/api/admin/users",
    createAdminUserRouter({
      adminUserService,
      auditLogService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );
  app.use(
    "/api/admin/bookings",
    createAdminBookingRouter({
      bookingService,
      auditLogService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );
  app.use(
    "/api/admin/events",
    createAdminEventRouter({
      eventService,
      auditLogService,
      notificationService,
      reviewService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );
  app.use(
    "/api/events",
    createEventRouter({
      eventService,
      auditLogService,
      reviewService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );
  app.use(
    "/api/events",
    createEventBookingRouter({
      bookingService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );
  app.use(
    "/api/bookings",
    createBookingRouter({
      bookingService,
      jwtSecret,
      UserModel: injectedUserModel,
    }),
  );

  app.use((req, res, next) => next(new ApiError(404, "Route not found.")));
  app.use(errorMiddleware);

  return app;
}

module.exports = { createApp };
