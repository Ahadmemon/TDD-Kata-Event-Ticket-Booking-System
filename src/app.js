const express = require("express");
const UserModel = require("./models/User");
const { createAuthRouter } = require("./routes/authRoutes");

function createApp({
  UserModel: injectedUserModel = UserModel,
  jwtSecret = process.env.JWT_SECRET,
} = {}) {
  const app = express();

  app.use(express.json({ limit: "10kb" }));
  app.use("/api/auth", createAuthRouter({ UserModel: injectedUserModel, jwtSecret }));

  app.use((error, req, res, next) => {
    if (error.code === 11000) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    if (error.type === "entity.parse.failed") {
      return res.status(400).json({ message: "Invalid JSON request body." });
    }

    console.error(error);
    return res.status(500).json({ message: "An unexpected error occurred." });
  });

  return app;
}

module.exports = { createApp };
