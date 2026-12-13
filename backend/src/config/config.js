const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../../../.env") });
const { isIso4217CurrencyCode } = require("../utils/currency");

function getConfig(env = process.env) {
  const port = Number(env.PORT ?? 3000);
  const maxPasswordResets = Number(env.MAX_PASSWORD_RESETS ?? 3);
  const jwtSecret = env.JWT_SECRET;
  const mongoUri = typeof env.MONGO_URI === "string" ? env.MONGO_URI.trim() : "";

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  if (!Number.isSafeInteger(maxPasswordResets) || maxPasswordResets < 1) {
    throw new Error("MAX_PASSWORD_RESETS must be a positive integer.");
  }

  if (
    typeof jwtSecret !== "string" ||
    Buffer.byteLength(jwtSecret, "utf8") < 32
  ) {
    throw new Error("JWT_SECRET must be set to a random value of at least 32 bytes.");
  }

  if (!mongoUri) {
    throw new Error("MONGO_URI must be set before starting the server.");
  }

  const corsOrigins = String(env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const defaultEventCurrency = String(env.DEFAULT_EVENT_CURRENCY ?? "INR")
    .trim()
    .toUpperCase();
  if (!isIso4217CurrencyCode(defaultEventCurrency)) {
    throw new Error("DEFAULT_EVENT_CURRENCY must be an ISO 4217 currency code.");
  }

  return {
    corsOrigins,
    defaultEventCurrency,
    jwtSecret,
    maxPasswordResets,
    mongoUri,
    port,
  };
}

module.exports = { getConfig };
