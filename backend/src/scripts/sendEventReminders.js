const mongoose = require("mongoose");
const { getConfig } = require("../config/config");
const { connectToDatabase } = require("../config/database");
const UserModel = require("../models/User");
const BookingModel = require("../models/Booking");
const EventModel = require("../models/Event");
const NotificationModel = require("../models/Notification");
const { createEmailService } = require("../services/emailService");
const { createNotificationService } = require("../services/notificationService");

async function main() {
  const config = getConfig();
  try {
    await connectToDatabase(config.mongoUri);
    const notificationService = createNotificationService({
      NotificationModel,
      UserModel,
      BookingModel,
      EventModel,
      emailService: createEmailService(),
    });
    const result = await notificationService.sendUpcomingEventReminders();
    console.log(
      `Event reminders processed: ${result.notificationsCreated} notifications, ${result.emailsSent} emails sent, ${result.emailsFailed} email failures.`,
    );
    if (result.emailsFailed > 0) process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Event reminder run failed:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { main };
