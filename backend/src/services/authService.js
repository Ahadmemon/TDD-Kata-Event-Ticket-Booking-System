const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const ApiError = require("../utils/ApiError");
const {
  getAccountSetupInput,
  getLoginInput,
  getRegistrationInput,
} = require("../validators/authValidator");

const PASSWORD_ROUNDS = 12;
const ACCOUNT_SETUP_LIFETIME_MS = 24 * 60 * 60 * 1000;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function createToken(user, jwtSecret) {
  return jwt.sign(
    {
      sub: String(user._id ?? user.id),
      role: user.role ?? "user",
      sessionVersion: user.sessionVersion ?? 0,
    },
    jwtSecret,
    { expiresIn: "1h" },
  );
}

function toPublicUser(user) {
  const activeAdmin = user.role === "admin";
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    role: activeAdmin ? "admin" : "user",
  };
}

function createAuthService({
  UserModel,
  jwtSecret,
  termsVersion = process.env.TERMS_VERSION ?? "draft-1",
  privacyVersion = process.env.PRIVACY_VERSION ?? "draft-1",
  clock = () => new Date(),
}) {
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
    const acceptedAt = new Date(clock());
    const user = await UserModel.create({
      name,
      email,
      password: hashedPassword,
      consent: {
        termsAcceptedAt: acceptedAt,
        termsVersion,
        privacyAcceptedAt: acceptedAt,
        privacyVersion,
      },
    });
    return { user: toPublicUser(user), token: createToken(user, jwtSecret) };
  }

  async function login(body) {
    const { email, password } = getLoginInput(body);
    const user = await UserModel.findOne({ email }).select("+password");

    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new ApiError(401, "Invalid email or password.");
    }
    if (user.status === "suspended" || user.status === "pending") {
      throw new ApiError(403, "This account is not active.");
    }

    user.lastLoginAt = new Date(clock());
    if (typeof user.save === "function") await user.save();
    return { user: toPublicUser(user), token: createToken(user, jwtSecret) };
  }

  async function completeAccountSetup(body) {
    const { token, newPassword } = getAccountSetupInput(body);
    const lookup = UserModel.findOne({
      accountSetupTokenHash: hashToken(token),
    });
    const user =
      typeof lookup?.select === "function"
        ? await lookup.select("+accountSetupTokenHash +accountSetupExpiresAt")
        : await lookup;
    if (
      !user ||
      user.status !== "pending" ||
      !user.accountSetupExpiresAt ||
      user.accountSetupExpiresAt <= new Date(clock())
    ) {
      throw new ApiError(400, "This account setup link is invalid or expired.");
    }

    const acceptedAt = new Date(clock());
    user.password = await bcrypt.hash(newPassword, PASSWORD_ROUNDS);
    user.emailVerified = true;
    user.status = "active";
    user.accountSetupTokenHash = null;
    user.accountSetupExpiresAt = null;
    user.sessionVersion = (user.sessionVersion ?? 0) + 1;
    user.consent = {
      termsAcceptedAt: acceptedAt,
      termsVersion,
      privacyAcceptedAt: acceptedAt,
      privacyVersion,
    };
    await user.save();
    return { user: toPublicUser(user), token: createToken(user, jwtSecret) };
  }

  return { completeAccountSetup, login, register };
}

module.exports = { createAuthService };
