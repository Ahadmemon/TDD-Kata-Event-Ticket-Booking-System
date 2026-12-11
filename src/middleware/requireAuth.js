const jwt = require("jsonwebtoken");
const ApiError = require("../utils/ApiError");

function createRequireAuth(jwtSecret) {
  if (typeof jwtSecret !== "string" || !jwtSecret) {
    throw new Error("A JWT secret is required to protect routes.");
  }

  return function requireAuth(req, res, next) {
    const authorization = req.get("authorization") ?? "";
    const match = authorization.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      return next(new ApiError(401, "Authentication required."));
    }

    let claims;
    try {
      claims = jwt.verify(match[1], jwtSecret);
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        return next(new ApiError(401, "Invalid or expired token."));
      }

      return next(error);
    }

    if (typeof claims !== "object" || claims === null || typeof claims.sub !== "string") {
      return next(new ApiError(401, "Invalid or expired token."));
    }

    req.auth = {
      userId: claims.sub,
      role: typeof claims.role === "string" ? claims.role : "user",
    };
    return next();
  };
}

function requireRole(...allowedRoles) {
  if (allowedRoles.length === 0 || allowedRoles.some((role) => typeof role !== "string")) {
    throw new Error("At least one valid role is required.");
  }

  return function authorizeRole(req, res, next) {
    if (!req.auth) {
      return next(new ApiError(401, "Authentication required."));
    }

    if (!allowedRoles.includes(req.auth.role)) {
      return next(new ApiError(403, "Insufficient permissions."));
    }

    return next();
  };
}

module.exports = { createRequireAuth, requireRole };
