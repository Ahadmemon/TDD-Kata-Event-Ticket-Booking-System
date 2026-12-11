const express = require("express");
const { createAuthController } = require("../controllers/authController");

function createAuthRouter(options) {
  const router = express.Router();
  const authController = createAuthController(options);

  router.post("/register", authController.register);
  router.post("/login", authController.login);

  return router;
}

module.exports = { createAuthRouter };
