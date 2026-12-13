const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError");
const { EMAIL_PATTERN } = require("../utils/validation");

const USER_STATUSES = ["pending", "active", "suspended", "deleted"];
const MAX_PAGE_SIZE = 100;
const ACCOUNT_SETUP_LIFETIME_MS = 24 * 60 * 60 * 1000;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toPublicAdminUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    role: user.role === "admin" ? "admin" : "user",
    status: user.deletedAt ? "deleted" : user.status ?? "active",
    emailVerified: Boolean(user.emailVerified),
    lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt).toISOString() : null,
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
    deletionRequestedAt: user.deletionRequestedAt ?? null,
    deletedAt: user.deletedAt ?? null,
  };
}

function createAdminUserService({
  UserModel,
  emailService,
  clock = () => new Date(),
}) {
  if (!UserModel) throw new Error("A user model is required for user management.");

  function parsePagination(query) {
    const page = query.page === undefined ? 1 : Number(query.page);
    const limit = query.limit === undefined ? 20 : Number(query.limit);
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > MAX_PAGE_SIZE
    ) {
      throw new ApiError(400, "User pagination must use a positive page and a limit up to 100.");
    }
    return { page, limit };
  }

  function getFilter(query) {
    const filter = {};
    if (query.status !== undefined) {
      if (!USER_STATUSES.includes(query.status)) {
        throw new ApiError(400, "Status must be pending, active, suspended, or deleted.");
      }
      if (query.status === "deleted") {
        filter.deletedAt = { $ne: null };
      } else {
        filter.status = query.status;
        if (query.status === "active") filter.deletedAt = null;
      }
    }
    if (query.search !== undefined) {
      if (typeof query.search !== "string" || query.search.trim().length > 120) {
        throw new ApiError(400, "User search must be a string up to 120 characters.");
      }
      const search = new RegExp(escapeRegExp(query.search.trim()), "i");
      if (query.search.trim()) {
        filter.$or = [{ name: search }, { email: search }];
      }
    }
    return filter;
  }

  async function listUsers(query = {}) {
    const { page, limit } = parsePagination(query);
    const filter = getFilter(query);
    const [users, total] = await Promise.all([
      UserModel.find(filter)
        .select("_id name email role status emailVerified lastLoginAt createdAt deletionRequestedAt deletedAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      UserModel.countDocuments(filter),
    ]);
    const totalPages = Math.ceil(total / limit);
    return {
      users: users.map(toPublicAdminUser),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && totalPages > 0,
      },
    };
  }

  async function setUserStatus(actorId, userId, status) {
    if (!mongoose.Types.ObjectId.isValid(actorId) || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ApiError(400, "A valid actor and user ID are required.");
    }
    if (!["active", "suspended"].includes(status)) {
      throw new ApiError(400, "Status must be active or suspended.");
    }
    if (String(actorId) === String(userId)) {
      throw new ApiError(409, "Administrators cannot change their own account status.");
    }
    const user = await UserModel.findById(userId);
    if (!user) throw new ApiError(404, "User not found.");
    if (user.role === "admin") {
      throw new ApiError(409, "The single administrator account cannot be changed here.");
    }
    if ((user.status ?? "active") === status && !user.deletedAt) {
      return { user: toPublicAdminUser(user), changed: false };
    }

    user.status = status;
    if (status === "active") user.deletedAt = null;
    user.sessionVersion = (user.sessionVersion ?? 0) + 1;
    await user.save();
    return { user: toPublicAdminUser(user), changed: true };
  }

  async function deleteUser(actorId, userId) {
    if (!mongoose.Types.ObjectId.isValid(actorId) || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ApiError(400, "A valid actor and user ID are required.");
    }
    if (String(actorId) === String(userId)) {
      throw new ApiError(409, "Administrators cannot delete their own account.");
    }
    const user = await UserModel.findById(userId);
    if (!user || user.role === "admin") {
      throw new ApiError(404, "Client account not found.");
    }
    if (user.deletedAt) throw new ApiError(409, "This account has already been removed.");
    user.deletedAt = new Date(clock());
    user.status = "suspended";
    user.sessionVersion = (user.sessionVersion ?? 0) + 1;
    await user.save();
    return toPublicAdminUser(user);
  }

  async function sendSetupEmail(user, token) {
    if (!emailService?.sendAccountSetupEmail) {
      throw new ApiError(503, "Account setup email delivery is not configured.");
    }
    try {
      await emailService.sendAccountSetupEmail({
        email: user.email,
        name: user.name,
        token,
      });
    } catch {
      throw new ApiError(
        502,
        "The account remains pending because its setup email could not be sent. Retry the setup email from the user list.",
      );
    }
  }

  async function createUser(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(400, "A user object is required.");
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!name || name.length > 100 || !EMAIL_PATTERN.test(email) || email.length > 254) {
      throw new ApiError(400, "A name up to 100 characters and valid email are required.");
    }
    if (await UserModel.findOne({ email })) {
      throw new ApiError(409, "An account with this email already exists.");
    }

    const token = crypto.randomBytes(32).toString("base64url");
    const temporaryPassword = crypto.randomBytes(32).toString("base64url");
    const user = await UserModel.create({
      name,
      email,
      password: await bcrypt.hash(temporaryPassword, 12),
      role: "user",
      status: "pending",
      emailVerified: false,
      accountSetupTokenHash: hashToken(token),
      accountSetupExpiresAt: new Date(
        new Date(clock()).getTime() + ACCOUNT_SETUP_LIFETIME_MS,
      ),
    });
    await sendSetupEmail(user, token);
    return { user: toPublicAdminUser(user), setupEmailSent: true };
  }

  async function resendSetupEmail(userId) {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new ApiError(400, "A valid user ID is required.");
    }
    const user = await UserModel.findById(userId);
    if (!user || user.status !== "pending" || user.role === "admin") {
      throw new ApiError(404, "Pending client account not found.");
    }
    const token = crypto.randomBytes(32).toString("base64url");
    user.accountSetupTokenHash = hashToken(token);
    user.accountSetupExpiresAt = new Date(
      new Date(clock()).getTime() + ACCOUNT_SETUP_LIFETIME_MS,
    );
    await user.save();
    await sendSetupEmail(user, token);
    return { user: toPublicAdminUser(user), setupEmailSent: true };
  }

  return {
    createUser,
    deleteUser,
    listUsers,
    resendSetupEmail,
    setUserStatus,
  };
}

module.exports = { createAdminUserService, toPublicAdminUser };
