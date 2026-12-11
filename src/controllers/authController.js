const ApiResponse = require("../utils/ApiResponse");

function createAuthController({ authService }) {
  async function register(req, res) {
    const data = await authService.register(req.body);
    return res
      .status(201)
      .json(new ApiResponse("User registered successfully.", data));
  }

  async function login(req, res) {
    const data = await authService.login(req.body);
    return res.status(200).json(new ApiResponse("Login successful.", data));
  }

  return { register, login };
}

module.exports = { createAuthController };
