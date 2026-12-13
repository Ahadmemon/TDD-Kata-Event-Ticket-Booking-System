const ApiResponse = require("../utils/ApiResponse");

function createReviewController({ reviewService, auditLogService }) {
  async function submit(req, res) {
    const review = await reviewService.submitReview(
      req.auth.userId,
      req.params.eventId,
      req.body,
    );
    return res
      .status(200)
      .json(new ApiResponse("Review saved successfully.", { review }));
  }

  async function listForEvent(req, res) {
    const data = await reviewService.listEventReviews(
      req.params.eventId,
      req.query,
    );
    return res
      .status(200)
      .json(new ApiResponse("Event reviews retrieved successfully.", data));
  }

  async function getMine(req, res) {
    const data = await reviewService.getMyReview(
      req.auth.userId,
      req.params.eventId,
    );
    return res
      .status(200)
      .json(new ApiResponse("Your event review retrieved successfully.", data));
  }

  async function listForModeration(req, res) {
    const data = await reviewService.listForModeration(req.query);
    return res
      .status(200)
      .json(new ApiResponse("Reviews retrieved successfully.", data));
  }

  async function moderate(req, res) {
    const review = await reviewService.moderateReview(
      req.params.reviewId,
      req.body,
      req.auth.userId,
    );
    await auditLogService.recordAdminAction({
      actorId: req.auth.userId,
      action: "review.moderated",
      targetType: "review",
      targetId: review.id,
      details: { status: review.status },
    });
    return res
      .status(200)
      .json(new ApiResponse("Review moderation updated.", { review }));
  }

  return { getMine, listForEvent, listForModeration, moderate, submit };
}

module.exports = { createReviewController };
