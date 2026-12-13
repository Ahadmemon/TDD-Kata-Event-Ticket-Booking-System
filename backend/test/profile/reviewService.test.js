const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { test } = require("node:test");
const { createReviewService } = require("../../src/services/reviewService");

function createHarness() {
  const userId = new mongoose.Types.ObjectId().toString();
  const eventId = new mongoose.Types.ObjectId().toString();
  const moderatorId = new mongoose.Types.ObjectId().toString();
  const event = {
    _id: new mongoose.Types.ObjectId(eventId),
    status: "completed",
    endsAt: new Date("2026-11-30T12:00:00.000Z"),
  };
  const reviews = new Map();
  const bookings = new Set([userId]);

  const ReviewModel = {
    async findOneAndUpdate(filter, update) {
      const key = `${filter.userId}:${filter.eventId}`;
      const review = reviews.get(key) ?? {
        _id: new mongoose.Types.ObjectId(),
        userId: filter.userId,
        eventId: filter.eventId,
        status: update.$setOnInsert.status,
        createdAt: new Date("2026-11-30T13:00:00.000Z"),
      };
      Object.assign(review, update.$set);
      review.updatedAt = new Date("2026-11-30T14:00:00.000Z");
      reviews.set(key, review);
      return review;
    },
    async aggregate() {
      const visible = [...reviews.values()].filter(
        (review) => review.status === "published",
      );
      return visible.length
        ? [
            {
              averageRating:
                visible.reduce((sum, review) => sum + review.rating, 0) /
                visible.length,
              total: visible.length,
            },
          ]
        : [];
    },
    find(filter) {
      let result = [...reviews.values()].filter((review) =>
        Object.entries(filter).every(([key, value]) => review[key] === value),
      );
      const query = {
        sort() {
          return this;
        },
        skip(count) {
          result = result.slice(count);
          return this;
        },
        limit(count) {
          result = result.slice(0, count);
          return this;
        },
        then(resolve, reject) {
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return query;
    },
    async countDocuments(filter) {
      return [...reviews.values()].filter((review) =>
        Object.entries(filter).every(([key, value]) => review[key] === value),
      ).length;
    },
    async findById(id) {
      const review = [...reviews.values()].find(
        (item) => String(item._id) === String(id),
      );
      if (!review) return null;
      return {
        ...review,
        async save() {
          const key = `${this.userId}:${this.eventId}`;
          reviews.set(key, this);
        },
      };
    },
  };

  const service = createReviewService({
    ReviewModel,
    EventModel: {
      async findById(id) {
        return String(event._id) === id ? event : null;
      },
    },
    BookingModel: {
      async findOne(filter) {
        return bookings.has(String(filter.userId)) &&
          filter.status === "confirmed"
          ? { status: "confirmed" }
          : null;
      },
    },
    clock: () => new Date("2026-12-01T12:00:00.000Z"),
  });
  return { service, userId, eventId, moderatorId, reviews, event };
}

test("reviews require a confirmed booking and remain unique per user and event", async () => {
  const { service, userId, eventId, reviews } = createHarness();
  const created = await service.submitReview(userId, eventId, {
    rating: 5,
    comment: "  Excellent event.  ",
  });
  const updated = await service.submitReview(userId, eventId, {
    rating: 4,
    comment: "Updated review",
  });

  assert.equal(created.comment, "Excellent event.");
  assert.equal(updated.rating, 4);
  assert.equal(reviews.size, 1);
  await assert.rejects(
    service.submitReview(userId, eventId, { rating: 6 }),
    { statusCode: 400 },
  );
});

test("hidden reviews stay hidden when edited and are excluded from public ratings", async () => {
  const { service, userId, eventId, moderatorId } = createHarness();
  await service.submitReview(userId, eventId, { rating: 2, comment: "Review" });
  const review = [...(await service.listForModeration({})).reviews][0];
  await service.moderateReview(review.id, { status: "hidden" }, moderatorId);
  await service.submitReview(userId, eventId, {
    rating: 5,
    comment: "Edited after moderation",
  });
  const publicReviews = await service.listEventReviews(eventId, {});

  assert.deepEqual(publicReviews.summary, { averageRating: 0, total: 0 });
  assert.deepEqual(publicReviews.reviews, []);
});

test("review submission requires a completed event and a confirmed booking", async () => {
  const { service, userId, eventId, event } = createHarness();
  event.endsAt = new Date("2026-12-02T12:00:00.000Z");
  await assert.rejects(
    service.submitReview(userId, eventId, { rating: 5 }),
    { statusCode: 409 },
  );
});
