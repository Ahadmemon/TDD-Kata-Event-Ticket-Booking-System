const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError");
const { ALL_PERMISSIONS } = require("../config/adminPermissions");

function createRequireAuth(jwtSecret, { UserModel } = {}) {
  if (typeof jwtSecret !== "string" || !jwtSecret) {
    throw new Error("A JWT secret is required to protect routes.");
  }

  return async function requireAuth(req, res, next) {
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

    try {
      if (!UserModel) {
        req.auth = {
          userId: claims.sub,
          role: typeof claims.role === "string" ? claims.role : "user",
        };
        return next();
      }

      if (
        typeof UserModel.findById !== "function" ||
        !mongoose.Types.ObjectId.isValid(claims.sub)
      ) {
        return next(new ApiError(401, "Invalid or expired token."));
      }

      const lookup = UserModel.findById(claims.sub);
      const user =
        typeof lookup?.select === "function"
          ? await lookup.select(
              "_id role status sessionVersion",
            )
          : await lookup;

      if (
        !user ||
        user.status === "suspended" ||
        user.status === "pending" ||
        (user.sessionVersion ?? 0) !== (claims.sessionVersion ?? 0)
      ) {
        return next(new ApiError(401, "Invalid or expired token."));
      }

      const activeAdmin = user.role === "admin";
      req.auth = {
        userId: String(user._id ?? user.id),
        role: activeAdmin ? "admin" : "user",
      };
      return next();
    } catch (error) {
      return next(error);
    }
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

function requirePermission(permission) {
  if (!ALL_PERMISSIONS.includes(permission)) {
    throw new Error("A valid permission is required.");
  }

  return function authorizePermission(req, res, next) {
    if (!req.auth) {
      return next(new ApiError(401, "Authentication required."));
    }

    if (req.auth.role !== "admin") {
      return next(new ApiError(403, "Insufficient permissions."));
    }

    return next();
  };
}

module.exports = { createRequireAuth, requirePermission, requireRole };
