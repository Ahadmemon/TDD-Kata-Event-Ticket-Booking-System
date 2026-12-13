const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError");

function withSession(query, session) {
  return session && typeof query?.session === "function"
    ? query.session(session)
    : query;
}

function withSelect(query, fields) {
  return typeof query?.select === "function" ? query.select(fields) : query;
}

function notificationPreferences(user) {
  return typeof user.notificationPreferences?.toObject === "function"
    ? user.notificationPreferences.toObject()
    : user.notificationPreferences ?? {};
}

function createNotificationService({
  NotificationModel,
  UserModel,
  BookingModel,
  EventModel,
  emailService,
  clock = () => new Date(),
}) {
  if (!NotificationModel || !UserModel || !emailService) {
    throw new Error("Notification, user, and email services are required.");
  }

  async function createNotification({
    userId,
    type,
    title,
    message,
    relatedType = "",
    relatedId = "",
    dedupeKey,
    session,
  }) {
    const userQuery = withSelect(
      withSession(UserModel.findById(userId), session),
      "name email notificationPreferences",
    );
    const user = await userQuery;
    if (!user) throw new ApiError(404, "Notification recipient not found.");
    const preferences = notificationPreferences(user);
    const showInApp = preferences.inApp !== false;
    const sendEmail = preferences.email !== false;
    if (!showInApp && !sendEmail) return null;

    const notification = {
      userId,
      type,
      title,
      message,
      relatedType,
      relatedId: String(relatedId),
      dedupeKey,
      inAppVisible: showInApp,
      emailStatus: sendEmail ? "pending" : "not_requested",
    };
    try {
      const [created] = await NotificationModel.create(
        [notification],
        session ? { session } : undefined,
      );
      return created;
    } catch (error) {
      if (error.code !== 11000 || !dedupeKey) throw error;
      const existing = await withSession(
        NotificationModel.findOne({ dedupeKey }),
        session,
      );
      if (!existing) throw error;
      return existing;
    }
  }

  async function deliverEmail(notificationId) {
    const notification = await NotificationModel.findById(notificationId);
    if (!notification || notification.emailStatus !== "pending") return;
    const user = await withSelect(
      UserModel.findById(notification.userId),
      "name email",
    );
    if (!user) {
      await NotificationModel.updateOne(
        { _id: notificationId, emailStatus: "pending" },
        { $set: { emailStatus: "failed" } },
      );
      return "failed";
    }
    try {
      await emailService.sendNotificationEmail({
        email: user.email,
        name: user.name,
        title: notification.title,
        message: notification.message,
      });
    } catch {
      await NotificationModel.updateOne(
        { _id: notificationId, emailStatus: "pending" },
        { $set: { emailStatus: "failed" } },
      );
      return "failed";
    }
    await NotificationModel.updateOne(
      { _id: notificationId, emailStatus: "pending" },
      { $set: { emailStatus: "sent" } },
    );
    return "sent";
  }

  async function notifyBookingConfirmation({ session, userId, booking, event }) {
    const notification = await createNotification({
      session,
      userId,
      type: "booking.confirmed",
      title: "Booking confirmed",
      message: `${booking.tickets} ${booking.tickets === 1 ? "ticket" : "tickets"} for ${event.title} are confirmed. Booking total: ${new Intl.NumberFormat("en", { style: "currency", currency: booking.currency ?? event.currency ?? "USD" }).format(booking.totalPrice)}.`,
      relatedType: "booking",
      relatedId: booking._id ?? booking.id,
      dedupeKey: `booking-confirmed:${booking._id ?? booking.id}`,
    });
    const adminNotifications = await createAdminBookingNotifications({
      session,
      booking,
      event,
      cancelled: false,
    });
    return [
      ...(notification?._id ? [notification._id] : []),
      ...adminNotifications,
    ];
  }

  async function notifyBookingCancelled({ session, userId, booking, event }) {
    const notification = await createNotification({
      session,
      userId,
      type: "booking.cancelled",
      title: "Booking cancelled",
      message: `Your booking for ${event.title} has been cancelled.`,
      relatedType: "booking",
      relatedId: booking._id ?? booking.id,
      dedupeKey: `booking-cancelled:${booking._id ?? booking.id}`,
    });
    const adminNotifications = await createAdminBookingNotifications({
      session,
      booking,
      event,
      cancelled: true,
    });
    return [
      ...(notification?._id ? [notification._id] : []),
      ...adminNotifications,
    ];
  }

  async function createAdminBookingNotifications({
    session,
    booking,
    event,
    cancelled,
  }) {
    const admins = await withSelect(
      withSession(
        UserModel.find({ role: "admin" }),
        session,
      ),
      "_id notificationPreferences",
    );
    const notifications = [];
    for (const admin of admins) {
      const notification = await createNotification({
        session,
        userId: admin._id,
        type: cancelled ? "booking.cancelled" : "booking.new",
        title: cancelled ? "A booking was cancelled" : "New ticket booking",
        message: cancelled
          ? `A booking for ${event.title} was cancelled.`
          : `${booking.tickets} ${booking.tickets === 1 ? "ticket" : "tickets"} were booked for ${event.title}.`,
        relatedType: "booking",
        relatedId: booking._id ?? booking.id,
        dedupeKey: `admin-booking:${cancelled ? "cancelled" : "confirmed"}:${booking._id ?? booking.id}:${admin._id}`,
      });
      if (notification?._id) notifications.push(notification._id);
    }
    return notifications;
  }

  async function notifyEventAttendees(event, change) {
    if (!BookingModel) return;
    const bookingQuery = BookingModel.find({
      eventId: event._id ?? event.id,
      status: "confirmed",
    });
    const userIds = await bookingQuery.distinct("userId");
    const rescheduled = change.type === "rescheduled";
    const createdNotifications = [];
    for (const userId of userIds) {
      const notification = await createNotification({
        userId,
        type: rescheduled ? "event.rescheduled" : "event.cancelled",
        title: rescheduled ? "Event rescheduled" : "Event cancelled",
        message: rescheduled
          ? `${event.title} has a new schedule. Please review the updated event details.`
          : `${event.title} has been cancelled. Please contact support if you need assistance.`,
        relatedType: "event",
        relatedId: event._id ?? event.id,
        dedupeKey: `event-change:${event._id ?? event.id}:${new Date(event.updatedAt).getTime()}:${userId}`,
      });
      if (notification?._id) createdNotifications.push(notification._id);
    }
    const emailStatuses = [];
    for (const notificationId of createdNotifications) {
      emailStatuses.push(await deliverEmail(notificationId));
    }
    return { notifications: createdNotifications.length, emailStatuses };
  }

  async function sendUpcomingEventReminders() {
    if (!EventModel || !BookingModel) {
      throw new Error("Event and booking models are required for reminders.");
    }
    const now = new Date(clock());
    const reminderWindowEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const events = await EventModel.find({
      status: "published",
      startsAt: { $gt: now, $lte: reminderWindowEnd },
    }).select("_id title startsAt");
    let notificationsCreated = 0;
    let emailsSent = 0;
    let emailsFailed = 0;

    for (const event of events) {
      const userIds = await BookingModel.find({
        eventId: event._id,
        status: "confirmed",
      }).distinct("userId");
      for (const userId of userIds) {
        const user = await withSelect(
          UserModel.findById(userId),
          "notificationPreferences",
        );
        if (!user || notificationPreferences(user).eventReminders === false) {
          continue;
        }
        const notification = await createNotification({
          userId,
          type: "event.reminder",
          title: "Your event is coming up",
          message: `${event.title} starts within the next 24 hours.`,
          relatedType: "event",
          relatedId: event._id,
          dedupeKey: `event-reminder:${event._id}:${new Date(event.startsAt).getTime()}:${userId}`,
        });
        if (!notification?._id) continue;
        notificationsCreated += 1;
        const status = await deliverEmail(notification._id);
        if (status === "sent") emailsSent += 1;
        if (status === "failed") emailsFailed += 1;
      }
    }
    return { notificationsCreated, emailsSent, emailsFailed };
  }

  async function listMine(userId, query = {}) {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new ApiError(400, "A valid user ID is required.");
    }
    const page = query.page === undefined ? 1 : Number(query.page);
    const limit = query.limit === undefined ? 20 : Number(query.limit);
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 50
    ) {
      throw new ApiError(400, "Notification pagination must use a positive page and a limit up to 50.");
    }
    const filter = { userId, inAppVisible: true };
    const [notifications, total, unreadCount] = await Promise.all([
      NotificationModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      NotificationModel.countDocuments(filter),
      NotificationModel.countDocuments({ ...filter, readAt: null }),
    ]);
    const totalPages = Math.ceil(total / limit);
    return {
      notifications: notifications.map((notification) => ({
        id: String(notification._id ?? notification.id),
        type: notification.type,
        title: notification.title,
        message: notification.message,
        relatedType: notification.relatedType,
        relatedId: notification.relatedId,
        emailStatus: notification.emailStatus,
        readAt: notification.readAt,
        createdAt: notification.createdAt,
      })),
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && totalPages > 0,
      },
    };
  }

  async function markRead(userId, notificationId, readAll = false) {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new ApiError(400, "A valid user ID is required.");
    }
    const now = new Date();
    if (readAll) {
      const result = await NotificationModel.updateMany(
        { userId, inAppVisible: true, readAt: null },
        { $set: { readAt: now } },
      );
      return { updated: result.modifiedCount ?? 0 };
    }
    if (!mongoose.Types.ObjectId.isValid(notificationId)) {
      throw new ApiError(400, "A valid notification ID is required.");
    }
    const notification = await NotificationModel.findOneAndUpdate(
      { _id: notificationId, userId, inAppVisible: true },
      { $set: { readAt: now } },
      { new: true },
    );
    if (!notification) throw new ApiError(404, "Notification not found.");
    return { id: String(notification._id), readAt: notification.readAt };
  }

  async function deleteMine(userId, notificationId) {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new ApiError(400, "A valid user ID is required.");
    }
    if (!mongoose.Types.ObjectId.isValid(notificationId)) {
      throw new ApiError(400, "A valid notification ID is required.");
    }
    const result = await NotificationModel.deleteOne({
      _id: notificationId,
      userId,
      inAppVisible: true,
    });
    if (!result.deletedCount) throw new ApiError(404, "Notification not found.");
    return { deleted: result.deletedCount };
  }

  async function deleteAllMine(userId) {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new ApiError(400, "A valid user ID is required.");
    }
    const result = await NotificationModel.deleteMany({
      userId,
    });
    return { deleted: result.deletedCount ?? 0 };
  }

  return {
    deleteAllMine,
    deleteMine,
    deliverEmail,
    listMine,
    markRead,
    notifyBookingCancelled,
    notifyBookingConfirmation,
    notifyEventAttendees,
    sendUpcomingEventReminders,
  };
}

module.exports = { createNotificationService };
