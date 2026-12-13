const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const { createNotificationService } = require("../../src/services/notificationService");

function createHarness({ emailFailure = false } = {}) {
  const userId = new mongoose.Types.ObjectId();
  const notificationDocuments = new Map();
  const user = {
    _id: userId,
    name: "Alex User",
    email: "alex@example.com",
    notificationPreferences: {
      email: true,
      inApp: true,
      eventReminders: true,
    },
  };
  const NotificationModel = {
    async create(documents) {
      return documents.map((input) => {
        const document = {
          ...input,
          _id: new mongoose.Types.ObjectId(),
          createdAt: new Date("2026-12-01T12:00:00.000Z"),
          readAt: null,
        };
        notificationDocuments.set(String(document._id), document);
        return document;
      });
    },
    async findById(id) {
      return notificationDocuments.get(String(id)) ?? null;
    },
    async updateOne(filter, update) {
      const notification = notificationDocuments.get(String(filter._id));
      if (!notification || notification.emailStatus !== filter.emailStatus) {
        return { modifiedCount: 0 };
      }
      Object.assign(notification, update.$set);
      return { modifiedCount: 1 };
    },
    async deleteOne(filter) {
      const notification = notificationDocuments.get(String(filter._id));
      if (
        !notification ||
        String(notification.userId) !== String(filter.userId) ||
        notification.inAppVisible !== filter.inAppVisible
      ) {
        return { deletedCount: 0 };
      }
      notificationDocuments.delete(String(filter._id));
      return { deletedCount: 1 };
    },
    async deleteMany(filter) {
      let deletedCount = 0;
      for (const [id, notification] of notificationDocuments) {
        if (
          String(notification.userId) === String(filter.userId) &&
          (filter.inAppVisible === undefined ||
            notification.inAppVisible === filter.inAppVisible)
        ) {
          notificationDocuments.delete(id);
          deletedCount += 1;
        }
      }
      return { deletedCount };
    },
    async findOneAndUpdate(filter, update) {
      const notification = notificationDocuments.get(String(filter._id));
      if (
        !notification ||
        String(notification.userId) !== String(filter.userId) ||
        notification.inAppVisible !== filter.inAppVisible
      ) {
        return null;
      }
      Object.assign(notification, update.$set);
      return notification;
    },
    async updateMany(filter, update) {
      let modifiedCount = 0;
      for (const notification of notificationDocuments.values()) {
        if (
          String(notification.userId) === String(filter.userId) &&
          notification.inAppVisible === filter.inAppVisible &&
          notification.readAt === filter.readAt
        ) {
          Object.assign(notification, update.$set);
          modifiedCount += 1;
        }
      }
      return { modifiedCount };
    },
    find(filter) {
      let docs = [...notificationDocuments.values()].filter((item) =>
        Object.entries(filter).every(
          ([key, value]) => String(item[key]) === String(value),
        ),
      );
      const query = {
        sort() {
          return this;
        },
        skip(count) {
          docs = docs.slice(count);
          return this;
        },
        limit(count) {
          docs = docs.slice(0, count);
          return this;
        },
        then(resolve, reject) {
          return Promise.resolve(docs).then(resolve, reject);
        },
      };
      return query;
    },
    async countDocuments(filter) {
      return [...notificationDocuments.values()].filter((item) =>
        Object.entries(filter).every(
          ([key, value]) => String(item[key]) === String(value),
        ),
      ).length;
    },
  };
  let emailSent = 0;
  const service = createNotificationService({
    NotificationModel,
    UserModel: {
      find() {
        return { select: async () => [] };
      },
      findById(id) {
        const found = String(id) === String(userId) ? user : null;
        return { select: async () => found };
      },
    },
    BookingModel: {},
    emailService: {
      async sendNotificationEmail() {
        if (emailFailure) throw new Error("SMTP delivery failed");
        emailSent += 1;
      },
    },
  });
  return { service, notificationDocuments, userId, emailSent: () => emailSent };
}

test("stores booking notifications before sending email and records delivery state", async () => {
  const { service, notificationDocuments, userId, emailSent } = createHarness();
  const notificationIds = await service.notifyBookingConfirmation({
    userId,
    booking: {
      _id: new mongoose.Types.ObjectId(),
      tickets: 2,
      totalPrice: 40,
      currency: "INR",
    },
    event: { title: "Test concert" },
  });
  assert.equal(notificationIds.length, 1);
  const document = [...notificationDocuments.values()][0];
  assert.equal(document.emailStatus, "pending");
  assert.equal(document.inAppVisible, true);
  assert.equal(await service.deliverEmail(notificationIds[0]), "sent");
  assert.equal([...notificationDocuments.values()][0].emailStatus, "sent");
  assert.equal(emailSent(), 1);
});

test("records failed email delivery while preserving the in-app notification", async () => {
  const { service, notificationDocuments, userId } = createHarness({
    emailFailure: true,
  });
  const id = await service.notifyBookingCancelled({
    userId,
    booking: { _id: new mongoose.Types.ObjectId() },
    event: { title: "Test concert" },
  });

  assert.equal(await service.deliverEmail(id[0]), "failed");
  assert.equal([...notificationDocuments.values()][0].emailStatus, "failed");
  const inbox = await service.listMine(String(userId));
  assert.equal(inbox.notifications.length, 1);
  assert.equal(inbox.notifications[0].emailStatus, "failed");
});

test("notification reads are owner-scoped and mark-all updates only unread items", async () => {
  const { service, notificationDocuments, userId } = createHarness();
  const [notificationId] = await service.notifyBookingConfirmation({
    userId,
    booking: { _id: new mongoose.Types.ObjectId(), tickets: 1, totalPrice: 20 },
    event: { title: "Test concert" },
  });
  const otherUserId = new mongoose.Types.ObjectId().toString();

  await assert.rejects(service.markRead(otherUserId, notificationId), {
    statusCode: 404,
  });
  const marked = await service.markRead(String(userId), notificationId);
  assert.equal(marked.id, String(notificationId));
  assert.ok(marked.readAt instanceof Date);
  assert.equal(
    [...notificationDocuments.values()][0].readAt.getTime(),
    marked.readAt.getTime(),
  );
  assert.deepEqual(await service.markRead(String(userId), undefined, true), {
    updated: 0,
  });
});

test("notification deletion is owner-scoped and supports deleting all own notifications", async () => {
  const { service, notificationDocuments, userId } = createHarness();
  const [firstId] = await service.notifyBookingConfirmation({
    userId,
    booking: { _id: new mongoose.Types.ObjectId(), tickets: 1, totalPrice: 20 },
    event: { title: "First concert" },
  });
  const [secondId] = await service.notifyBookingConfirmation({
    userId,
    booking: { _id: new mongoose.Types.ObjectId(), tickets: 1, totalPrice: 25 },
    event: { title: "Second concert" },
  });
  const hiddenId = new mongoose.Types.ObjectId().toString();
  const otherUserId = new mongoose.Types.ObjectId().toString();
  const otherUserNotificationId = new mongoose.Types.ObjectId().toString();
  notificationDocuments.set(hiddenId, {
    _id: hiddenId,
    userId,
    inAppVisible: false,
  });
  notificationDocuments.set(otherUserNotificationId, {
    _id: otherUserNotificationId,
    userId: otherUserId,
    inAppVisible: true,
  });

  await assert.rejects(
    service.deleteMine(new mongoose.Types.ObjectId().toString(), firstId),
    { statusCode: 404 },
  );
  assert.deepEqual(await service.deleteMine(String(userId), firstId), {
    deleted: 1,
  });
  assert.equal(notificationDocuments.has(String(firstId)), false);
  assert.equal(notificationDocuments.has(String(secondId)), true);

  assert.deepEqual(await service.deleteAllMine(String(userId)), { deleted: 2 });
  assert.equal(notificationDocuments.size, 1);
  assert.equal(notificationDocuments.has(otherUserNotificationId), true);
  assert.deepEqual(await service.deleteAllMine(String(userId)), { deleted: 0 });
});
