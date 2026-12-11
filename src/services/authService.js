const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const ApiError = require("../utils/ApiError");
const { getLoginInput, getRegistrationInput } = require("../validators/authValidator");

const PASSWORD_ROUNDS = 12;

function createToken(user, jwtSecret) {
  return jwt.sign(
    { sub: String(user._id ?? user.id), role: user.role ?? "user" },
    jwtSecret,
    { expiresIn: "1h" },
  );
}

function toPublicUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    role: user.role ?? "user",
  };
}

function createAuthService({ UserModel, jwtSecret }) {
  if (typeof jwtSecret !== "string" || !jwtSecret) {
    throw new Error("A JWT secret is required by the auth service.");
  }

  async function register(body) {
    const { name, email, password } = getRegistrationInput(body);
    const existingUser = await UserModel.findOne({ email });

    if (existingUser) {
      throw new ApiError(409, "An account with this email already exists.");
    }

    const hashedPassword = await bcrypt.hash(password, PASSWORD_ROUNDS);
    const user = await UserModel.create({ name, email, password: hashedPassword });
    return { user: toPublicUser(user), token: createToken(user, jwtSecret) };
  }

  async function login(body) {
    const { email, password } = getLoginInput(body);
    const user = await UserModel.findOne({ email }).select("+password");

    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new ApiError(401, "Invalid email or password.");
    }

    return { user: toPublicUser(user), token: createToken(user, jwtSecret) };
  }

  return { login, register };
}

module.exports = { createAuthService };
