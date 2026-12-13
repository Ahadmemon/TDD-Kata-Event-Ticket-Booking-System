const ApiError = require("../utils/ApiError");

function getReviewInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Review must be an object.");
  }
  if (Object.keys(body).some((key) => !["rating", "comment"].includes(key))) {
    throw new ApiError(400, "Review may contain only a rating and comment.");
  }
  const { rating } = body;
  const comment = body.comment === undefined ? "" : body.comment;
  if (!Number.isSafeInteger(rating) || rating < 1 || rating > 5) {
    throw new ApiError(400, "Rating must be a whole number from 1 to 5.");
  }
  if (typeof comment !== "string" || comment.trim().length > 2000) {
    throw new ApiError(400, "Review comment must be at most 2000 characters.");
  }
  return { rating, comment: comment.trim() };
}

function getReviewListQuery(query = {}) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 50
  ) {
    throw new ApiError(400, "Review pagination must use a positive page and a limit up to 50.");
  }
  return { page, limit };
}

function getReviewModerationInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Review moderation must be an object.");
  }
  if (!["published", "hidden"].includes(body.status)) {
    throw new ApiError(400, "Review status must be published or hidden.");
  }
  return { status: body.status };
}

module.exports = {
  getReviewInput,
  getReviewListQuery,
  getReviewModerationInput,
};
