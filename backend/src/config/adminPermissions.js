const PERMISSIONS = Object.freeze({
  EVENTS_READ: "events:read",
  EVENTS_MANAGE: "events:manage",
  BOOKINGS_READ: "bookings:read",
  BOOKINGS_SUPPORT: "bookings:support",
  USERS_READ: "users:read",
  USERS_MANAGE: "users:manage",
  REVIEWS_READ: "reviews:read",
  REVIEWS_MODERATE: "reviews:moderate",
});

const ALL_PERMISSIONS = Object.freeze(Object.values(PERMISSIONS));

module.exports = {
  ALL_PERMISSIONS,
  PERMISSIONS,
};
