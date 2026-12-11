const jwt = require("jsonwebtoken");

function createRequireAuth(jwtSecret) {
  if (typeof jwtSecret !== "string" || !jwtSecret) {
    throw new Error("A JWT secret is required to protect routes.");
  }

  return function requireAuth(req, res, next) {
    const authorization = req.get("authorization") ?? "";
    const match = authorization.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      return res.status(401).json({ message: "Authentication required." });
    }

    let claims;
    try {
      claims = jwt.verify(match[1], jwtSecret);
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        return res.status(401).json({ message: "Invalid or expired token." });
      }

      return next(error);
    }

    if (typeof claims !== "object" || claims === null || typeof claims.sub !== "string") {
      return res.status(401).json({ message: "Invalid or expired token." });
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
      return res.status(401).json({ message: "Authentication required." });
    }

    if (!allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({ message: "Insufficient permissions." });
    }

    return next();
  };
}

module.exports = { createRequireAuth, requireRole };
