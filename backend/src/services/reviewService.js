const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError");
const {
  getReviewInput,
  getReviewListQuery,
  getReviewModerationInput,
} = require("../validators/reviewValidator");

function toPublicReview(review) {
  const data = typeof review.toObject === "function" ? review.toObject() : review;
  return {
    id: String(data._id ?? data.id),
    rating: data.rating,
    comment: data.comment ?? "",
    createdAt: new Date(data.createdAt).toISOString(),
    updatedAt: new Date(data.updatedAt).toISOString(),
  };
}

function createReviewService({
  ReviewModel,
  EventModel,
  BookingModel,
  clock = () => new Date(),
}) {
  if (!ReviewModel || !EventModel || !BookingModel) {
    throw new Error("Review, event, and booking models are required.");
  }

  function validateId(id, label) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(400, `A valid ${label} is required.`);
    }
  }

  async function getReviewableEvent(eventId) {
    validateId(eventId, "event ID");
    const event = await EventModel.findById(eventId);
    if (
      !event ||
      !["published", "completed"].includes(event.status)
    ) {
      throw new ApiError(404, "Event not found.");
    }
    return event;
  }

  async function submitReview(userId, eventId, body) {
    validateId(userId, "user ID");
    const { rating, comment } = getReviewInput(body);
    const event = await getReviewableEvent(eventId);
    if (new Date(event.endsAt) > new Date(clock())) {
      throw new ApiError(409, "Reviews are available after the event has ended.");
    }
    const booking = await BookingModel.findOne({
      userId,
      eventId,
      status: "confirmed",
    });
    if (!booking) {
      throw new ApiError(403, "A confirmed booking is required to review this event.");
    }

    try {
      const review = await ReviewModel.findOneAndUpdate(
        { userId, eventId },
        {
          $set: { rating, comment },
          $setOnInsert: { userId, eventId, status: "published" },
        },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
      );
      return toPublicReview(review);
    } catch (error) {
      if (error.code === 11000) {
        throw new ApiError(409, "You have already reviewed this event.");
      }
      throw error;
    }
  }

  async function listEventReviews(eventId, query) {
    await getReviewableEvent(eventId);
    const { page, limit } = getReviewListQuery(query);
    const eventObjectId = new mongoose.Types.ObjectId(eventId);
    const filter = { eventId: eventObjectId, status: "published" };
    const [summary = {}] = await ReviewModel.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$rating" },
          total: { $sum: 1 },
        },
      },
    ]);
    const [reviews, total] = await Promise.all([
      ReviewModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      ReviewModel.countDocuments(filter),
    ]);
    const totalPages = Math.ceil(total / limit);
    return {
      summary: {
        averageRating: summary.averageRating
          ? Number(summary.averageRating.toFixed(2))
          : 0,
        total,
      },
      reviews: reviews.map(toPublicReview),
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

  async function getMyReview(userId, eventId) {
    validateId(userId, "user ID");
    await getReviewableEvent(eventId);
    const review = await ReviewModel.findOne({ userId, eventId });
    return {
      review: review
        ? { ...toPublicReview(review), status: review.status }
        : null,
    };
  }

  async function listForModeration(query) {
    const { page, limit } = getReviewListQuery(query);
    const status = query.status ?? "published";
    if (!["published", "hidden"].includes(status)) {
      throw new ApiError(400, "Review status must be published or hidden.");
    }
    const filter = { status };
    const [reviews, total] = await Promise.all([
      ReviewModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      ReviewModel.countDocuments(filter),
    ]);
    const totalPages = Math.ceil(total / limit);
    return {
      reviews: reviews.map((review) => {
        const data = typeof review.toObject === "function" ? review.toObject() : review;
        return {
          ...toPublicReview(data),
          userId: String(data.userId),
          eventId: String(data.eventId),
          status: data.status,
          moderatedBy: data.moderatedBy ? String(data.moderatedBy) : null,
          moderatedAt: data.moderatedAt ?? null,
        };
      }),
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

  async function getEventRatingSummaries(eventIds) {
    const validIds = eventIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    if (validIds.length === 0) return {};
    const summaries = await ReviewModel.aggregate([
      {
        $match: {
          eventId: { $in: validIds },
          status: "published",
        },
      },
      {
        $group: {
          _id: "$eventId",
          averageRating: { $avg: "$rating" },
          total: { $sum: 1 },
        },
      },
    ]);
    return Object.fromEntries(
      summaries.map((summary) => [
        String(summary._id),
        {
          averageRating: Number(summary.averageRating.toFixed(2)),
          total: summary.total,
        },
      ]),
    );
  }

  async function moderateReview(reviewId, body, moderatorId) {
    validateId(reviewId, "review ID");
    const { status } = getReviewModerationInput(body);
    const review = await ReviewModel.findById(reviewId);
    if (!review) throw new ApiError(404, "Review not found.");
    review.status = status;
    review.moderatedBy = moderatorId;
    review.moderatedAt = new Date(clock());
    await review.save();
    return {
      ...toPublicReview(review),
      status: review.status,
      moderatedBy: String(review.moderatedBy),
      moderatedAt: review.moderatedAt,
    };
  }

  return {
    listEventReviews,
    listForModeration,
    getMyReview,
    getEventRatingSummaries,
    moderateReview,
    submitReview,
  };
}

module.exports = { createReviewService, toPublicReview };
